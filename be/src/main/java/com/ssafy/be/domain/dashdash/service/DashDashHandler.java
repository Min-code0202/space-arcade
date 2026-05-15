package com.ssafy.be.domain.dashdash.service;

import com.ssafy.be.domain.dashdash.dto.request.DashEndPayload;
import com.ssafy.be.domain.dashdash.dto.request.DashScoreUpdatePayload;
import com.ssafy.be.domain.dashdash.dto.response.DashParticipantResponse;
import com.ssafy.be.domain.dashdash.dto.response.DashRankingUpdatePayload;
import com.ssafy.be.domain.dashdash.dto.response.DashStartPayload;
import com.ssafy.be.domain.dashdash.exception.DashDashErrorType;
import com.ssafy.be.domain.dashdash.model.DashMatch;
import com.ssafy.be.domain.dashdash.model.DashPlayer;
import com.ssafy.be.domain.dashdash.repository.DashMatchRepository;
import com.ssafy.be.domain.dashdash.repository.DashPlayerRepository;
import com.ssafy.be.domain.game.entity.type.GameType;
import com.ssafy.be.domain.game.event.GameEndedEvent;
import com.ssafy.be.domain.game.service.GameHandler;
import com.ssafy.be.domain.room.exception.RoomErrorType;
import com.ssafy.be.domain.room.model.Room;
import com.ssafy.be.domain.room.repository.RoomParticipantRepository;
import com.ssafy.be.domain.room.repository.RoomRepository;
import com.ssafy.be.domain.room.repository.RoomTotalScoreRepository;
import com.ssafy.be.domain.room.scheduler.RoomScheduler;
import com.ssafy.be.domain.room.util.RankBasedScoreCalculator;
import com.ssafy.be.domain.user.model.Guest;
import com.ssafy.be.domain.user.repository.GuestRepository;
import com.ssafy.be.global.exception.BusinessException;
import com.ssafy.be.global.infra.redis.RedisOperator;
import com.ssafy.be.global.websocket.dto.RoomPublishTask;
import com.ssafy.be.global.websocket.publisher.RoomPublisher;
import jakarta.annotation.PreDestroy;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.context.ApplicationEventPublisher;
import org.springframework.stereotype.Service;

import java.time.Instant;
import java.time.format.DateTimeParseException;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Optional;
import java.util.Set;
import java.util.concurrent.ConcurrentHashMap;
import java.util.concurrent.Executors;
import java.util.concurrent.ScheduledExecutorService;
import java.util.concurrent.ScheduledFuture;
import java.util.concurrent.ThreadLocalRandom;
import java.util.concurrent.TimeUnit;

import static com.ssafy.be.global.websocket.publisher.type.DestType.BROADCAST;
import static com.ssafy.be.global.websocket.publisher.type.DestType.PRIVATE;
import static com.ssafy.be.global.websocket.publisher.type.RoomEventType.DASH_DASH_RANKING_UPDATE;
import static com.ssafy.be.global.websocket.publisher.type.RoomEventType.DASH_DASH_START;

@Slf4j
@Service
@RequiredArgsConstructor
public class DashDashHandler implements GameHandler {
    // 1500ms 주기 — 모든 미니게임 통일 (100명 매치 부하 통일 정책).
    private static final long RANK_BROADCAST_INTERVAL_MS = 1500L;
    // 안전망 — 한 명이 영원히 미완료 시 강제 종료.
    // 슬롯 reveal(2.5s) + slot 호흡(3s) + 포탈(3s) + mount(~1s) + 게임(60s) + 결과 연출(7s) + 여유(8.5s) = 95s.
    // scheduledStartAt 자체는 GameService.MATCH_START_DELAY_SECONDS로 단일 소스 관리.
    private static final int FORCE_END_DELAY_SECONDS = 95;
    // 게임 종료 후 결과 카드(FinalRanking)를 노출할 시간. HEXA/PLAGUE/BLOSSOM과 일치 (7s).
    // 이 시간 후 GameEndedEvent → GamePage가 누적 랭킹(GAME_INTERMEDIATE_RANK) 화면으로 전환.
    private static final int FINAL_RESULT_HOLD_SECONDS = 7;

    private final DashMatchRepository matchRepository;
    private final DashPlayerRepository playerRepository;
    private final DashDashSessionRegistry sessionRegistry;
    private final RoomRepository roomRepository;
    private final RoomParticipantRepository roomParticipantRepository;
    private final RoomTotalScoreRepository roomTotalScoreRepository;
    private final GuestRepository guestRepository;
    private final RedisOperator redisOperator;
    private final RoomPublisher roomPublisher;
    private final RoomScheduler roomScheduler;
    private final ApplicationEventPublisher eventPublisher;

    private final ScheduledExecutorService broadcastExecutor = Executors.newScheduledThreadPool(1);
    private final ConcurrentHashMap<String, ScheduledFuture<?>> rankingTasks = new ConcurrentHashMap<>();
    private final ConcurrentHashMap<String, List<PlayerScoreEntry>> lastBroadcastSnapshots = new ConcurrentHashMap<>();

    @Override
    public GameType getType() {
        return GameType.DASH_DASH;
    }

    @Override
    public void init(Room room) {
        String roomId = room.roomId();
        ensurePlayersInitialized(roomId);
    }

    @Override
    public void start(Room room, long scheduledStartAt) {
        String roomId = room.roomId();
        // GameService에서 단일 소스로 전달된 scheduledStartAt을 Match 생성 시 사용.
        DashMatch match = ensureMatch(roomId, scheduledStartAt);

        roomPublisher.publish(RoomPublishTask.of(BROADCAST, DASH_DASH_START, roomId, null, DashStartPayload.from(match)));
        startRankingTicker(roomId);
        // 안전망: 누군가 끝까지 END_MINIGAME 안 보내도 강제 종료 → 다음 게임으로 진행
        roomScheduler.scheduleTask(roomId, FORCE_END_DELAY_SECONDS, () -> end(room));
    }

    @Override
    public void end(Room room) {
        String roomId = room.roomId();
        DashMatch match = matchRepository.findByRoomId(roomId).orElse(null);
        if (match == null || match.finalRankingPublished()) {
            stopRankingTicker(roomId);
            return;
        }

        DashMatch publishedMatch = match.publishFinalRanking(Instant.now());
        matchRepository.save(publishedMatch);

        RankingSnapshot snapshot = buildRankingSnapshot(roomId);
        persistTotalScores(roomId, snapshot);
        // 점수 변동 없는 솔로/빠른 종료 케이스에서 publishRankingUpdate의 skip-equals 가드 때문에
        // FE가 ranking을 한 번도 못 받는 버그 방어. dedup snapshot을 비우고 마지막 1회 강제 broadcast.
        lastBroadcastSnapshots.remove(roomId);
        publishRankingUpdate(roomId);
        stopRankingTicker(roomId);
        roomScheduler.cancelScheduledTask(roomId);  // 안전망 타임아웃 task 정리

        // 결과 카드를 7초 노출한 뒤 누적 점수 화면(GAME_INTERMEDIATE_RANK)으로 진행.
        // HEXA/PLAGUE/BLOSSOM과 동일 패턴 — 그동안 FE FinalRanking이 화면에 보이도록 보장.
        roomScheduler.scheduleTask(
                roomId,
                FINAL_RESULT_HOLD_SECONDS,
                () -> eventPublisher.publishEvent(new GameEndedEvent(roomId))
        );
    }

    public void handleReady(String roomId, Long userId, String sessionId) {
        validateRoomContext(roomId, userId);
        sessionRegistry.bind(sessionId, roomId, userId);
        ensurePlayer(roomId, userId, Instant.now());

        // start()가 먼저 호출되어 Match가 이미 생성된 정상 흐름. 비정상 race로 Match가 없는 경우는
        // 잠시 후 start()가 호출될 것이므로 START 재전송을 생략 (placeholder Match 생성 회피).
        matchRepository.findByRoomId(roomId)
                .ifPresent(match -> roomPublisher.publish(
                        RoomPublishTask.of(PRIVATE, DASH_DASH_START, roomId, userId, DashStartPayload.from(match))
                ));
    }

    /**
     * GameHandler.handleResync 구현 — Shell의 ROOM_RESYNC 흐름에서 호출됨.
     * Match가 있으면(start() 이미 실행됨) 현재 STOMP 세션을 재바인드하고 PRIVATE START 재발행.
     */
    @Override
    public boolean handleResync(String roomId, Long userId) {
        if (matchRepository.findByRoomId(roomId).isEmpty()) return false;
        try {
            String sessionId = org.springframework.messaging.simp.SimpAttributesContextHolder
                    .currentAttributes().getSessionId();
            handleReady(roomId, userId, sessionId);
            return true;
        } catch (IllegalStateException e) {
            // STOMP context 외부 호출 — sessionId 못 얻음
            return false;
        }
    }

    public void handleScoreUpdate(String roomId, Long userId, DashScoreUpdatePayload payload) {
        validateRoomContext(roomId, userId);
        Instant now = Instant.now();
        Instant clientSentAt = parseInstant(payload.sentAt());

        DashPlayer current = playerRepository.findByRoomIdAndUserId(roomId, userId)
                .orElseGet(() -> ensurePlayer(roomId, userId, now));

        if (current.finished() || isStale(current.lastClientSentAt(), clientSentAt)) {
            return;
        }

        playerRepository.save(roomId, current.updateScore(
                Math.max(0, payload.score()),
                Math.max(0, payload.combo()),
                now,
                clientSentAt
        ));
    }

    public void handleGameEnd(String roomId, Long userId, DashEndPayload payload) {
        validateRoomContext(roomId, userId);
        Instant now = Instant.now();

        DashPlayer current = playerRepository.findByRoomIdAndUserId(roomId, userId)
                .orElseGet(() -> ensurePlayer(roomId, userId, now));

        playerRepository.save(roomId, current.finish(Math.max(0, payload.score()), now));

        // 라이브 ranking은 1.5s scheduler에 위임 (모든 미니게임 통일 정책).
        endIfAllFinished(roomId);
    }

    public void handleDisconnect(String sessionId) {
        DashDashSessionRegistry.SessionBinding binding = sessionRegistry.remove(sessionId);
        if (binding == null || sessionRegistry.hasActiveSession(binding.roomId(), binding.userId())) {
            return;
        }

        playerRepository.findByRoomIdAndUserId(binding.roomId(), binding.userId())
                .ifPresent(player -> {
                    playerRepository.save(binding.roomId(), player.markDisconnected(Instant.now()));
                    publishRankingUpdate(binding.roomId());
                    endIfAllFinished(binding.roomId());
                });
    }

    @PreDestroy
    public void shutdown() {
        broadcastExecutor.shutdownNow();
    }

    /**
     * scheduledStartAt(GameService에서 단일 소스로 전달된 절대 시각, epoch ms)을 사용해 Match 생성.
     * 이미 존재하면 그대로 반환 (멱등).
     */
    private DashMatch ensureMatch(String roomId, long scheduledStartAt) {
        return matchRepository.findByRoomId(roomId)
                .orElseGet(() -> {
                    Instant now = Instant.now();
                    DashMatch match = DashMatch.create(
                            roomId,
                            now,
                            Instant.ofEpochMilli(scheduledStartAt),
                            ThreadLocalRandom.current().nextInt(1, Integer.MAX_VALUE)
                    );
                    matchRepository.save(match);
                    return match;
                });
    }

    private void ensurePlayersInitialized(String roomId) {
        Instant now = Instant.now();
        for (Long uid : resolveRoomUserIds(roomId)) {
            playerRepository.findByRoomIdAndUserId(roomId, uid)
                    .orElseGet(() -> ensurePlayer(roomId, uid, now));
        }
    }

    private DashPlayer ensurePlayer(String roomId, Long userId, Instant now) {
        DashPlayer player = DashPlayer.create(userId, resolveNickname(userId), now);
        playerRepository.save(roomId, player);
        return player;
    }

    private void startRankingTicker(String roomId) {
        rankingTasks.computeIfAbsent(roomId, ignored -> broadcastExecutor.scheduleAtFixedRate(
                () -> {
                    try {
                        publishRankingUpdate(roomId);
                    } catch (Exception e) {
                        log.error("Failed to publish dash dash ranking. roomId={}", roomId, e);
                    }
                },
                RANK_BROADCAST_INTERVAL_MS,
                RANK_BROADCAST_INTERVAL_MS,
                TimeUnit.MILLISECONDS
        ));
    }

    private void stopRankingTicker(String roomId) {
        ScheduledFuture<?> task = rankingTasks.remove(roomId);
        if (task != null) {
            task.cancel(false);
        }
        lastBroadcastSnapshots.remove(roomId);
    }

    private void publishRankingUpdate(String roomId) {
        RankingSnapshot snapshot = buildRankingSnapshot(roomId);
        if (snapshot.rankedPlayers().isEmpty()) {
            return;
        }

        // 이전 broadcast와 동일한 (userId, score, rank) 조합이면 skip
        List<PlayerScoreEntry> currentEntries = snapshot.rankedPlayers().stream()
                .map(rp -> new PlayerScoreEntry(rp.player().userId(), rp.player().score(), rp.rank()))
                .toList();
        List<PlayerScoreEntry> previous = lastBroadcastSnapshots.get(roomId);
        if (previous != null && previous.equals(currentEntries)) {
            return;
        }
        lastBroadcastSnapshots.put(roomId, currentEntries);

        // 단일 BROADCAST — Redis pub/sub로 모든 서버에 1회 전파.
        // 본인 rank/score는 FE가 participants에서 nickname 매칭으로 추출 (BLOSSOM/BUBBLE 패턴).
        DashRankingUpdatePayload payload = DashRankingUpdatePayload.builder()
                .rank(null)
                .score(null)
                .participants(snapshot.topParticipants())
                .updatedAt(snapshot.updatedAt().toString())
                .build();
        roomPublisher.publish(RoomPublishTask.of(BROADCAST, DASH_DASH_RANKING_UPDATE, roomId, null, payload));
    }

    private void persistTotalScores(String roomId, RankingSnapshot snapshot) {
        // 누적 점수는 raw score가 아닌 "순위 기반 환산 점수" — 1등=N점, N등=1점.
        // 게임마다 raw score scale이 달라도(DASH 수천 점 vs MZ 수백 점)
        // 플랫폼 zIncrBy 합산이 왜곡되지 않도록 통일.
        // snapshot.rankedPlayers().size()는 이전 매치 player repo 잔여물이 섞일 수 있어
        // 현재 방의 참가자 수를 직접 조회 (BulletDodge와 동일 패턴).
        int n = roomParticipantRepository.findAll(roomId).size();
        for (RankedPlayer rp : snapshot.rankedPlayers()) {
            roomTotalScoreRepository.save(roomId, rp.player().userId(),
                    RankBasedScoreCalculator.convert(rp.rank(), n));
        }
    }

    private void endIfAllFinished(String roomId) {
        if (!isAllFinished(roomId)) {
            return;
        }
        Room room = roomRepository.findById(roomId)
                .orElseThrow(() -> new BusinessException(RoomErrorType.ROOM_NOT_FOUND));
        end(room);
    }

    private boolean isAllFinished(String roomId) {
        List<DashPlayer> players = playerRepository.findAllByRoomId(roomId);
        if (players.isEmpty()) {
            return false;
        }
        List<Long> expectedUserIds = resolveRoomUserIds(roomId);
        return expectedUserIds.stream()
                .map(uid -> players.stream().filter(p -> p.userId().equals(uid)).findFirst())
                .allMatch(opt -> opt.isPresent() && (opt.get().finished() || opt.get().disconnected()));
    }

    private RankingSnapshot buildRankingSnapshot(String roomId) {
        List<DashPlayer> sorted = playerRepository.findAllByRoomId(roomId).stream()
                .sorted(Comparator.comparingInt(DashPlayer::score).reversed()
                        .thenComparing(p -> Optional.ofNullable(p.finishedAt()).orElse(p.lastUpdatedAt()),
                                Comparator.nullsLast(Comparator.naturalOrder()))
                        .thenComparing(DashPlayer::userId))
                .toList();

        List<RankedPlayer> rankedPlayers = new ArrayList<>(sorted.size());
        List<DashParticipantResponse> topParticipants = new ArrayList<>();
        for (int i = 0; i < sorted.size(); i++) {
            DashPlayer player = sorted.get(i);
            int rank = i + 1;
            rankedPlayers.add(new RankedPlayer(player, rank));
            if (topParticipants.size() < 10) {
                topParticipants.add(DashParticipantResponse.of(player.nickname(), rank, player.score()));
            }
        }
        return new RankingSnapshot(rankedPlayers, List.copyOf(topParticipants), Instant.now());
    }

    private void validateRoomContext(String roomId, Long userId) {
        Room room = roomRepository.findById(roomId)
                .orElseThrow(() -> new BusinessException(RoomErrorType.ROOM_NOT_FOUND));

        boolean isHost = room.hostId() != null && room.hostId().equals(userId);
        if (!isHost && !roomParticipantRepository.existsBy(roomId, userId)) {
            throw new BusinessException(DashDashErrorType.PLAYER_NOT_IN_ROOM);
        }
    }

    private List<Long> resolveRoomUserIds(String roomId) {
        Room room = roomRepository.findById(roomId)
                .orElseThrow(() -> new BusinessException(RoomErrorType.ROOM_NOT_FOUND));

        Set<Long> userIds = new LinkedHashSet<>();
        if (room.hostId() != null) {
            userIds.add(room.hostId());
        }

        Set<String> participantKeys = redisOperator.getKeys("room:" + roomId + ":participant:*");
        if (participantKeys != null) {
            participantKeys.stream()
                    .map(this::extractUserIdFromKey)
                    .filter(Optional::isPresent)
                    .map(Optional::get)
                    .forEach(userIds::add);
        }
        return List.copyOf(userIds);
    }

    private Optional<Long> extractUserIdFromKey(String key) {
        int idx = key.lastIndexOf(':');
        if (idx < 0 || idx == key.length() - 1) {
            return Optional.empty();
        }
        try {
            return Optional.of(Long.parseLong(key.substring(idx + 1)));
        } catch (NumberFormatException e) {
            return Optional.empty();
        }
    }

    private String resolveNickname(Long userId) {
        return guestRepository.findById(userId)
                .map(Guest::nickname)
                .filter(n -> !n.isBlank())
                .orElse("Player-" + userId);
    }

    private Instant parseInstant(String raw) {
        if (raw == null || raw.isBlank()) {
            return null;
        }
        try {
            return Instant.parse(raw);
        } catch (DateTimeParseException e) {
            return null;
        }
    }

    private boolean isStale(Instant prev, Instant incoming) {
        return prev != null && incoming != null && incoming.isBefore(prev);
    }

    private record RankedPlayer(DashPlayer player, int rank) {
    }

    private record RankingSnapshot(
            List<RankedPlayer> rankedPlayers,
            List<DashParticipantResponse> topParticipants,
            Instant updatedAt
    ) {
    }

    private record PlayerScoreEntry(Long userId, int score, int rank) {
    }
}
