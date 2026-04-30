package com.ssafy.be.domain.inthehexagon.service;

import com.ssafy.be.domain.game.entity.type.GameType;
import com.ssafy.be.domain.game.event.GameEndedEvent;
import com.ssafy.be.domain.game.service.GameHandler;
import com.ssafy.be.domain.inthehexagon.dto.request.HexagonEndPayload;
import com.ssafy.be.domain.inthehexagon.dto.request.HexagonScoreUpdatePayload;
import com.ssafy.be.domain.inthehexagon.dto.response.HexagonParticipantResponse;
import com.ssafy.be.domain.inthehexagon.dto.response.HexagonRankingUpdatePayload;
import com.ssafy.be.domain.inthehexagon.dto.response.HexagonStartPayload;
import com.ssafy.be.domain.inthehexagon.exception.HexagonErrorType;
import com.ssafy.be.domain.inthehexagon.model.HexagonMatch;
import com.ssafy.be.domain.inthehexagon.model.HexagonPlayer;
import com.ssafy.be.domain.inthehexagon.repository.HexagonMatchRepository;
import com.ssafy.be.domain.inthehexagon.repository.HexagonPlayerRepository;
import com.ssafy.be.domain.room.exception.RoomErrorType;
import com.ssafy.be.domain.room.model.Room;
import com.ssafy.be.domain.room.repository.RoomParticipantRepository;
import com.ssafy.be.domain.room.repository.RoomRepository;
import com.ssafy.be.domain.room.repository.RoomTotalScoreRepository;
import com.ssafy.be.domain.room.scheduler.RoomScheduler;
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
import static com.ssafy.be.global.websocket.publisher.type.RoomEventType.IN_THE_HEXAGON_RANKING_UPDATE;
import static com.ssafy.be.global.websocket.publisher.type.RoomEventType.IN_THE_HEXAGON_START;

@Slf4j
@Service
@RequiredArgsConstructor
public class InTheHexagonHandler implements GameHandler {
    private static final long RANK_BROADCAST_INTERVAL_MS = 300L;
    // 안전망 — 한 명이 영원히 미완료 시 강제 종료.
    // 슬롯 reveal(2.5s) + slot 호흡(3s) + 포탈(3s) + mount(~1s) + 게임(72s) + 결과 연출(7s) + 여유(7.5s) = 96s → 100s 라운드 업.
    // scheduledStartAt 자체는 GameService.MATCH_START_DELAY_SECONDS로 단일 소스 관리.
    private static final int FORCE_END_DELAY_SECONDS = 100;

    private final HexagonMatchRepository matchRepository;
    private final HexagonPlayerRepository playerRepository;
    private final HexagonSessionRegistry sessionRegistry;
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
        return GameType.IN_THE_HEXAGON;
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
        HexagonMatch match = ensureMatch(roomId, scheduledStartAt);

        roomPublisher.publish(RoomPublishTask.of(BROADCAST, IN_THE_HEXAGON_START, roomId, null, HexagonStartPayload.from(match)));
        startRankingTicker(roomId);
        // 안전망: 누군가 끝까지 END_MINIGAME 안 보내도 강제 종료 → 다음 게임으로 진행
        roomScheduler.scheduleTask(roomId, FORCE_END_DELAY_SECONDS, () -> end(room));
    }

    @Override
    public void end(Room room) {
        String roomId = room.roomId();
        HexagonMatch match = matchRepository.findByRoomId(roomId).orElse(null);
        if (match == null || match.finalRankingPublished()) {
            stopRankingTicker(roomId);
            return;
        }

        HexagonMatch publishedMatch = match.publishFinalRanking(Instant.now());
        matchRepository.save(publishedMatch);

        RankingSnapshot snapshot = buildRankingSnapshot(roomId);
        persistTotalScores(roomId, snapshot);
        // 마지막 게임에서도 minigame-result 화면이 빈 채로 안 나오도록 final ranking 1회 강제 broadcast.
        // 정상 흐름에선 publishRankingUpdate의 dedup 로직이 동일 snapshot이라 skip하지만,
        // ticker가 stop되기 직전에 마지막 업데이트가 누락될 수 있는 race를 방어.
        publishFinalRankingSnapshot(roomId, snapshot);
        stopRankingTicker(roomId);
        roomScheduler.cancelScheduledTask(roomId);  // 안전망 타임아웃 task 정리

        eventPublisher.publishEvent(new GameEndedEvent(roomId));
    }

    /**
     * 게임 종료 직전 final ranking snapshot을 강제로 1회 broadcast.
     * publishRankingUpdate의 dedup 로직과 무관하게 무조건 발화하여,
     * FE의 minigame-result 화면이 빈 liveRanking으로 렌더되는 것을 방지한다.
     */
    private void publishFinalRankingSnapshot(String roomId, RankingSnapshot snapshot) {
        if (snapshot.rankedPlayers().isEmpty()) return;

        for (RankedPlayer rp : snapshot.rankedPlayers()) {
            HexagonRankingUpdatePayload payload = HexagonRankingUpdatePayload.builder()
                    .rank(String.valueOf(rp.rank()))
                    .score(String.valueOf(rp.player().score()))
                    .participants(snapshot.topParticipants())
                    .updatedAt(snapshot.updatedAt().toString())
                    .build();
            roomPublisher.publish(RoomPublishTask.of(PRIVATE, IN_THE_HEXAGON_RANKING_UPDATE, roomId, rp.player().userId(), payload));
        }
    }

    public void handleReady(String roomId, Long userId, String sessionId) {
        validateRoomContext(roomId, userId);
        sessionRegistry.bind(sessionId, roomId, userId);
        ensurePlayer(roomId, userId, Instant.now());

        // start()가 먼저 호출되어 Match가 이미 생성된 정상 흐름. 비정상 race로 Match가 없는 경우는
        // 잠시 후 start()가 호출될 것이므로 START 재전송을 생략 (placeholder Match 생성 회피).
        matchRepository.findByRoomId(roomId)
                .ifPresent(match -> roomPublisher.publish(
                        RoomPublishTask.of(PRIVATE, IN_THE_HEXAGON_START, roomId, userId, HexagonStartPayload.from(match))
                ));
    }

    public void handleScoreUpdate(String roomId, Long userId, HexagonScoreUpdatePayload payload) {
        validateRoomContext(roomId, userId);
        Instant now = Instant.now();
        Instant clientSentAt = parseInstant(payload.sentAt());

        HexagonPlayer current = playerRepository.findByRoomIdAndUserId(roomId, userId)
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

    public void handleGameEnd(String roomId, Long userId, HexagonEndPayload payload) {
        validateRoomContext(roomId, userId);
        Instant now = Instant.now();

        HexagonPlayer current = playerRepository.findByRoomIdAndUserId(roomId, userId)
                .orElseGet(() -> ensurePlayer(roomId, userId, now));

        playerRepository.save(roomId, current.finish(Math.max(0, payload.score()), now));

        publishRankingUpdate(roomId);
        endIfAllFinished(roomId);
    }

    public void handleDisconnect(String sessionId) {
        HexagonSessionRegistry.SessionBinding binding = sessionRegistry.remove(sessionId);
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
    private HexagonMatch ensureMatch(String roomId, long scheduledStartAt) {
        return matchRepository.findByRoomId(roomId)
                .orElseGet(() -> {
                    Instant now = Instant.now();
                    HexagonMatch match = HexagonMatch.create(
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

    private HexagonPlayer ensurePlayer(String roomId, Long userId, Instant now) {
        HexagonPlayer player = HexagonPlayer.create(userId, resolveNickname(userId), now);
        playerRepository.save(roomId, player);
        return player;
    }

    private void startRankingTicker(String roomId) {
        rankingTasks.computeIfAbsent(roomId, ignored -> broadcastExecutor.scheduleAtFixedRate(
                () -> {
                    try {
                        publishRankingUpdate(roomId);
                    } catch (Exception e) {
                        log.error("Failed to publish hexagon ranking. roomId={}", roomId, e);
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

        for (RankedPlayer rp : snapshot.rankedPlayers()) {
            HexagonRankingUpdatePayload payload = HexagonRankingUpdatePayload.builder()
                    .rank(String.valueOf(rp.rank()))
                    .score(String.valueOf(rp.player().score()))
                    .participants(snapshot.topParticipants())
                    .updatedAt(snapshot.updatedAt().toString())
                    .build();
            roomPublisher.publish(RoomPublishTask.of(PRIVATE, IN_THE_HEXAGON_RANKING_UPDATE, roomId, rp.player().userId(), payload));
        }
    }

    private void persistTotalScores(String roomId, RankingSnapshot snapshot) {
        // 누적 점수는 raw score가 아닌 "순위 기반 환산 점수" — 1등=N점, N등=1점.
        // 게임마다 raw score scale이 달라도 플랫폼 zIncrBy 합산이 왜곡되지 않도록 통일.
        // snapshot.rankedPlayers().size()는 이전 매치 player repo 잔여물이 섞일 수 있어
        // 현재 방의 참가자 수를 직접 조회 (BulletDodge와 동일 패턴).
        int n = roomParticipantRepository.findAll(roomId).size();
        for (RankedPlayer rp : snapshot.rankedPlayers()) {
            int rankBasedScore = Math.max(1, n - rp.rank() + 1);
            roomTotalScoreRepository.save(roomId, rp.player().userId(), rankBasedScore);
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
        List<HexagonPlayer> players = playerRepository.findAllByRoomId(roomId);
        if (players.isEmpty()) {
            return false;
        }
        List<Long> expectedUserIds = resolveRoomUserIds(roomId);
        return expectedUserIds.stream()
                .map(uid -> players.stream().filter(p -> p.userId().equals(uid)).findFirst())
                .allMatch(opt -> opt.isPresent() && (opt.get().finished() || opt.get().disconnected()));
    }

    private RankingSnapshot buildRankingSnapshot(String roomId) {
        List<HexagonPlayer> sorted = playerRepository.findAllByRoomId(roomId).stream()
                .sorted(Comparator.comparingInt(HexagonPlayer::score).reversed()
                        .thenComparing(p -> Optional.ofNullable(p.finishedAt()).orElse(p.lastUpdatedAt()),
                                Comparator.nullsLast(Comparator.naturalOrder()))
                        .thenComparing(HexagonPlayer::userId))
                .toList();

        List<RankedPlayer> rankedPlayers = new ArrayList<>(sorted.size());
        List<HexagonParticipantResponse> topParticipants = new ArrayList<>();
        for (int i = 0; i < sorted.size(); i++) {
            HexagonPlayer player = sorted.get(i);
            int rank = i + 1;
            rankedPlayers.add(new RankedPlayer(player, rank));
            if (topParticipants.size() < 10) {
                topParticipants.add(HexagonParticipantResponse.of(player.nickname(), rank, player.score()));
            }
        }
        return new RankingSnapshot(rankedPlayers, List.copyOf(topParticipants), Instant.now());
    }

    private void validateRoomContext(String roomId, Long userId) {
        Room room = roomRepository.findById(roomId)
                .orElseThrow(() -> new BusinessException(RoomErrorType.ROOM_NOT_FOUND));

        boolean isHost = room.hostId() != null && room.hostId().equals(userId);
        if (!isHost && !roomParticipantRepository.existsBy(roomId, userId)) {
            throw new BusinessException(HexagonErrorType.PLAYER_NOT_IN_ROOM);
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

    private record RankedPlayer(HexagonPlayer player, int rank) {
    }

    private record RankingSnapshot(
            List<RankedPlayer> rankedPlayers,
            List<HexagonParticipantResponse> topParticipants,
            Instant updatedAt
    ) {
    }

    private record PlayerScoreEntry(Long userId, int score, int rank) {
    }
}
