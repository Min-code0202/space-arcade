package com.ssafy.be.domain.blossomslash.service;

import com.ssafy.be.domain.blossomslash.dto.request.BlossomJoinPayload;
import com.ssafy.be.domain.blossomslash.dto.request.BlossomScoreUpdatePayload;
import com.ssafy.be.domain.blossomslash.dto.request.BlossomSlashSocketRequest;
import com.ssafy.be.domain.blossomslash.dto.request.EndMinigamePayload;
import com.ssafy.be.domain.blossomslash.dto.response.BlossomErrorPayload;
import com.ssafy.be.domain.blossomslash.dto.response.BlossomParticipantResponse;
import com.ssafy.be.domain.blossomslash.dto.response.BlossomRankingUpdatePayload;
import com.ssafy.be.domain.blossomslash.dto.response.BlossomSlashSocketMessage;
import com.ssafy.be.domain.blossomslash.dto.response.BlossomStartPayload;
import com.ssafy.be.domain.blossomslash.dto.response.RankMinigamePayload;
import com.ssafy.be.domain.blossomslash.model.BlossomSlashMatch;
import com.ssafy.be.domain.blossomslash.model.BlossomSlashPlayer;
import com.ssafy.be.domain.blossomslash.repository.BlossomSlashMatchRepository;
import com.ssafy.be.domain.blossomslash.repository.BlossomSlashPlayerRepository;
import com.ssafy.be.domain.blossomslash.util.BlossomSlashRedisKeys;
import com.ssafy.be.domain.room.exception.RoomErrorType;
import com.ssafy.be.domain.room.model.Room;
import com.ssafy.be.domain.room.repository.RoomParticipantRepository;
import com.ssafy.be.domain.room.repository.RoomRepository;
import com.ssafy.be.domain.room.repository.RoomTotalScoreRepository;
import com.ssafy.be.domain.room.util.RankBasedScoreCalculator;
import com.ssafy.be.domain.user.model.Guest;
import com.ssafy.be.domain.user.repository.GuestRepository;
import com.ssafy.be.global.infra.redis.RedisOperator;
import com.ssafy.be.global.util.JsonConverter;
import com.ssafy.be.global.websocket.dto.RoomPublishTask;
import com.ssafy.be.global.websocket.publisher.RoomPublisher;
import jakarta.annotation.PreDestroy;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.beans.factory.ObjectProvider;
import org.springframework.messaging.simp.SimpMessagingTemplate;
import org.springframework.messaging.simp.SimpAttributesContextHolder;
import org.springframework.stereotype.Service;

import static com.ssafy.be.global.websocket.publisher.type.DestType.BROADCAST;
import static com.ssafy.be.global.websocket.publisher.type.DestType.PRIVATE;
import static com.ssafy.be.global.websocket.publisher.type.RoomEventType.BLOSSOM_FINAL_RANKING;
import static com.ssafy.be.global.websocket.publisher.type.RoomEventType.BLOSSOM_RANKING_UPDATE;
import static com.ssafy.be.global.websocket.publisher.type.RoomEventType.BLOSSOM_START;

import java.security.Principal;
import java.time.Instant;
import java.time.ZonedDateTime;
import java.time.format.DateTimeFormatter;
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
import java.util.concurrent.TimeUnit;

@Slf4j
@RequiredArgsConstructor
@Service
public class BlossomSlashSocketService {
    private static final String BLOSSOM_JOIN = "BLOSSOM_JOIN";
    private static final String BLOSSOM_SCORE_UPDATE = "BLOSSOM_SCORE_UPDATE";
    private static final String END_MINIGAME = "END_MINIGAME";
    private static final String ERROR_TYPE = "BLOSSOM_ERROR";
    private static final String ERROR_DESTINATION = "/queue/errors";
    // 1500ms 주기 — 모든 미니게임 통일 (100명 매치 부하 통일 정책).
    private static final long RANK_BROADCAST_INTERVAL_MS = 1500L;
    // scheduledStartAt 자체는 GameService.MATCH_START_DELAY_SECONDS로 단일 소스 관리되어
    // handler.start(room, scheduledStartAt) 인자로 전달된다. 자체 MATCH_START_DELAY_SECONDS 상수는 제거.

    private final JsonConverter jsonConverter;
    private final BlossomSlashMatchRepository blossomSlashMatchRepository;
    private final BlossomSlashPlayerRepository blossomSlashPlayerRepository;
    private final BlossomSlashSessionRegistry sessionRegistry;
    private final RoomRepository roomRepository;
    private final RoomParticipantRepository roomParticipantRepository;
    private final GuestRepository guestRepository;
    private final RedisOperator redisOperator;
    private final SimpMessagingTemplate messagingTemplate;
    private final RoomPublisher roomPublisher;
    private final RoomTotalScoreRepository roomTotalScoreRepository;
    private final ObjectProvider<BlossomSlashHandler> handlerProvider;

    private final ConcurrentHashMap<String, ScheduledFuture<?>> rankingTasks = new ConcurrentHashMap<>();
    // PRIVATE per-user 전환에 따라 dedup도 user-key 기반 (rank/score/floor/lastSuccessAt) 튜플 리스트로 변경.
    private final ConcurrentHashMap<String, List<PlayerScoreEntry>> lastBroadcastSnapshots = new ConcurrentHashMap<>();
    private final ScheduledExecutorService rankingExecutor = Executors.newScheduledThreadPool(1);

    public void handle(BlossomSlashSocketRequest request, String roomId, Principal principal) {
        handle(request, roomId, principal, resolveCurrentSessionId());
    }

    public void handle(BlossomSlashSocketRequest request, String roomId, Principal principal, String sessionId) {
        if (request == null || request.type() == null || request.type().isBlank()) {
            Long userId = extractUserId(principal);
            sendError(userId, "Invalid socket message type.", "BLOSSOM_400");
            return;
        }

        Long userId = extractUserId(principal);
        if (!validateRoomContext(roomId, userId)) {
            return;
        }
        sessionRegistry.bind(sessionId, roomId, userId);

        // match 생성/스케줄러 시작은 handler.init/start에서만 — FE 메시지가 일찍 와도 여기서 안 만듦.
        // 이래야 scheduledStartAt이 항상 handler.init 시점(=GAME_LOAD + 3s) 기준으로 계산되어
        // GAME_LOAD + 8s로 일관되게 보장됨.

        switch (request.type()) {
            case BLOSSOM_JOIN -> handleJoin(roomId, userId, request);
            case BLOSSOM_SCORE_UPDATE -> handleScoreUpdate(roomId, userId, request);
            case END_MINIGAME -> handleGameEnd(roomId, userId, request);
            default -> sendError(userId, "Unsupported blossom message type.", "BLOSSOM_404");
        }
    }

    public void handleDisconnect(String sessionId) {
        BlossomSlashSessionRegistry.SessionBinding binding = sessionRegistry.remove(sessionId);
        if (binding == null || sessionRegistry.hasActiveSession(binding.roomId(), binding.userId())) {
            return;
        }

        blossomSlashPlayerRepository.findByRoomIdAndUserId(binding.roomId(), binding.userId())
                .ifPresent(player -> {
                    blossomSlashPlayerRepository.save(binding.roomId(), player.disconnect(Instant.now()));
                    publishRankingUpdate(binding.roomId());
                    tryAutoComplete(binding.roomId());
                });
    }

    @PreDestroy
    public void shutdown() {
        rankingExecutor.shutdownNow();
    }

    private void handleJoin(String roomId, Long userId, BlossomSlashSocketRequest request) {
        // BLOSSOM_JOIN은 BE에서 무시 (BROADCAST + 절대시간 패턴으로 통일됨).
        // BLOSSOM_START는 handler.start()에서 BROADCAST로 발행.
        if (request.payload() != null) {
            convertPayload(request, BlossomJoinPayload.class, userId);
        }
        blossomSlashPlayerRepository.findByRoomIdAndUserId(roomId, userId)
                .orElseGet(() -> createPlayer(roomId, userId, Instant.now()));
        publishRankingUpdate(roomId);
    }

    private void handleScoreUpdate(String roomId, Long userId, BlossomSlashSocketRequest request) {
        BlossomScoreUpdatePayload payload = convertPayload(request, BlossomScoreUpdatePayload.class, userId);
        if (payload == null) {
            return;
        }

        Instant now = Instant.now();
        BlossomSlashPlayer current = blossomSlashPlayerRepository.findByRoomIdAndUserId(roomId, userId)
                .orElseGet(() -> createPlayer(roomId, userId, now));

        if (current.finished()) {
            return;
        }

        blossomSlashPlayerRepository.save(roomId, current.updateScore(
                Math.max(0, payload.score()),
                Math.max(0, payload.floor()),
                Math.max(0L, payload.lastSuccessAt()),
                now
        ));
    }

    private void handleGameEnd(String roomId, Long userId, BlossomSlashSocketRequest request) {
        EndMinigamePayload payload = convertPayload(request, EndMinigamePayload.class, userId);
        if (payload == null) {
            return;
        }

        Instant now = Instant.now();
        BlossomSlashPlayer current = blossomSlashPlayerRepository.findByRoomIdAndUserId(roomId, userId)
                .orElseGet(() -> createPlayer(roomId, userId, now));

        if (!current.finished()) {
            blossomSlashPlayerRepository.save(roomId, current.finish(Math.max(0, payload.score()), now));
        }

        // 라이브 ranking은 1.5s scheduler에 위임 (모든 미니게임 통일 정책).
        tryAutoComplete(roomId);
    }

    /**
     * 플레이어 entity만 초기화. Match는 startMatch(scheduledStartAt) 호출 시 생성된다 (단일 소스 원칙).
     */
    public void initializePlayers(Room room) {
        ensurePlayersInitialized(room.roomId());
    }

    /**
     * scheduledStartAt(GameService 단일 소스, epoch ms)을 사용해 Match 생성. 멱등.
     */
    private BlossomSlashMatch ensureMatch(String roomId, long scheduledStartAt) {
        return blossomSlashMatchRepository.findByRoomId(roomId)
                .orElseGet(() -> {
                    Instant now = Instant.now();
                    BlossomSlashMatch match = BlossomSlashMatch.create(
                            roomId, now, Instant.ofEpochMilli(scheduledStartAt)
                    );
                    blossomSlashMatchRepository.save(match);
                    return match;
                });
    }

    private void publishStart(String roomId) {
        blossomSlashMatchRepository.findByRoomId(roomId)
                .ifPresent(match -> {
                    BlossomStartPayload payload = BlossomStartPayload.from(match);
                    roomPublisher.publish(RoomPublishTask.of(BROADCAST, BLOSSOM_START, roomId, null, payload));
                });
    }

    /**
     * 재접속한 사용자에게 PRIVATE BLOSSOM_START 재발행. 활성 Match 없으면 false.
     */
    public boolean publishStartPrivateForResync(String roomId, Long userId) {
        BlossomSlashMatch match = blossomSlashMatchRepository.findByRoomId(roomId).orElse(null);
        if (match == null) return false;
        BlossomStartPayload payload = BlossomStartPayload.from(match);
        roomPublisher.publish(RoomPublishTask.of(
                com.ssafy.be.global.websocket.publisher.type.DestType.PRIVATE,
                BLOSSOM_START, roomId, userId, payload));
        return true;
    }

    public void startMatch(Room room, long scheduledStartAt) {
        String roomId = room.roomId();
        ensureMatch(roomId, scheduledStartAt);
        // BROADCAST + 절대시간 패턴: 첫 호출 시 BLOSSOM_START broadcast (computeIfAbsent로 1회만)
        boolean[] firstCall = {false};
        rankingTasks.computeIfAbsent(roomId, ignored -> {
            firstCall[0] = true;
            return rankingExecutor.scheduleAtFixedRate(
                () -> {
                    try {
                        publishRankingUpdate(roomId);
                        tryAutoComplete(roomId);
                    } catch (Exception exception) {
                        log.error("Failed to publish blossom slash ranking. roomId={}", roomId, exception);
                    }
                },
                RANK_BROADCAST_INTERVAL_MS,
                RANK_BROADCAST_INTERVAL_MS,
                TimeUnit.MILLISECONDS
            );
        });
        if (firstCall[0]) {
            publishStart(roomId);  // BROADCAST BLOSSOM_START (handler.start 첫 호출 1회)
        }
        publishRankingUpdate(roomId);
    }

    public boolean finalizeMatch(Room room) {
        String roomId = room.roomId();
        BlossomSlashMatch match = blossomSlashMatchRepository.findByRoomId(roomId).orElse(null);
        if (match == null || match.finalRankingPublished()) {
            return false;
        }

        blossomSlashMatchRepository.save(match.publishFinalRanking(Instant.now()));

        List<BlossomSlashPlayer> players = blossomSlashPlayerRepository.findAllByRoomId(roomId);

        // 누적 점수 반영 (게임당 1회): 순위 기반 (참가자 수 - rank + 1), competition ranking
        increaseTotalScore(room, players);

        // 최종 랭킹 private 전달
        RankingSnapshot snapshot = buildRankingSnapshot(players);
        for (RankedPlayer rankedPlayer : snapshot.rankedPlayers()) {
            RankMinigamePayload payload = RankMinigamePayload.builder()
                    .rank(rankedPlayer.rank())
                    .score(rankedPlayer.player().score())
                    .participants(snapshot.participants())
                    .build();
            roomPublisher.publish(RoomPublishTask.of(PRIVATE, BLOSSOM_FINAL_RANKING, roomId, rankedPlayer.player().userId(), payload));
        }

        // 점수 변동 없는 솔로/빠른 종료 케이스에서 publishRankingUpdate의 skip-equals 가드 때문에
        // FE가 BLOSSOM_RANKING_UPDATE를 한 번도 못 받는 버그 방어.
        // ranking 스케줄러 종료 전에 dedup snapshot 비우고 마지막 1회 강제 broadcast.
        lastBroadcastSnapshots.remove(roomId);
        publishRankingUpdate(roomId);

        // 1초 주기 broadcast 스케줄러 종료
        ScheduledFuture<?> rankingTask = rankingTasks.remove(roomId);
        if (rankingTask != null) {
            rankingTask.cancel(false);
        }
        lastBroadcastSnapshots.remove(roomId);

        // Redis 정리
        cleanupRedis(roomId);

        return true;
    }

    private void tryAutoComplete(String roomId) {
        BlossomSlashMatch match = blossomSlashMatchRepository.findByRoomId(roomId).orElse(null);
        if (match == null || match.finalRankingPublished()) {
            return;
        }

        List<BlossomSlashPlayer> players = blossomSlashPlayerRepository.findAllByRoomId(roomId);
        if (players.isEmpty()) {
            return;
        }

        List<Long> expectedUserIds = resolveRoomUserIds(roomId);
        boolean completed = expectedUserIds.stream()
                .map(userId -> players.stream().filter(player -> player.userId().equals(userId)).findFirst())
                .allMatch(optionalPlayer -> optionalPlayer.isPresent()
                        && (optionalPlayer.get().finished() || optionalPlayer.get().disconnected()));

        if (!completed) {
            return;
        }

        Room room = roomRepository.findById(roomId).orElse(null);
        if (room == null) {
            return;
        }

        // 핸들러를 통해 종료 → finalizeMatch + GameEndedEvent
        handlerProvider.getObject().end(room);
    }

    /**
     * 누적 점수 반영: 1224 ranking + N - rank + 1 변환은 RankBasedScoreCalculator가 담당.
     * 동점자는 같은 raw score를 갖고 같은 가산 점수를 받음.
     */
    private void increaseTotalScore(Room room, List<BlossomSlashPlayer> players) {
        String roomId = room.roomId();
        List<BlossomSlashPlayer> sorted = players.stream()
                .sorted(Comparator.comparingInt(BlossomSlashPlayer::score).reversed())
                .toList();

        // room.participantCount()는 호스트 중복 카운트 버그 → 실제 등록된 참가자 수로 직접 계산
        int n = roomParticipantRepository.findAll(roomId).size();
        RankBasedScoreCalculator.compute(sorted, BlossomSlashPlayer::score, n)
                .forEach(r -> roomTotalScoreRepository.save(roomId, r.entry().userId(), r.rankBasedScore()));
    }

    private void cleanupRedis(String roomId) {
        redisOperator.delete(BlossomSlashRedisKeys.getMatchKey(roomId));
        Set<String> keys = redisOperator.getKeys(BlossomSlashRedisKeys.getPlayerKeyPattern(roomId));
        if (keys != null) {
            keys.forEach(redisOperator::delete);
        }
    }

    /**
     * 라이브 랭킹 — 100명 매치 대응 위해 BROADCAST → PRIVATE per-user (FROG_HOP/CARROT 패턴 통일).
     *
     * 각 user에게 보내는 payload:
     *  - 본인 ≤ 5위: top5 (5행)
     *  - 본인 ≥ 6위: top5 + 본인 row (6행)
     *  - 페이로드에 본인의 rank/score/floor/lastSuccessAt 동봉
     *
     * 효율: BROADCAST ~6KB×100 = 600KB egress → PRIVATE ~360B×100 = 36KB. 약 17배 절감.
     */
    private void publishRankingUpdate(String roomId) {
        RankingSnapshot snapshot = buildRankingSnapshot(roomId);
        if (snapshot.rankedPlayers().isEmpty()) {
            return;
        }

        // 이전 broadcast와 동일한 (userId, rank, score, floor, lastSuccessAt) 조합이면 skip — 정적 구간 트래픽 0.
        List<PlayerScoreEntry> currentSnapshot = new ArrayList<>(snapshot.rankedPlayers().size());
        for (RankedPlayer rp : snapshot.rankedPlayers()) {
            BlossomSlashPlayer p = rp.player();
            currentSnapshot.add(new PlayerScoreEntry(p.userId(), rp.rank(), p.score(), p.floor(), p.lastSuccessAt()));
        }
        List<PlayerScoreEntry> previous = lastBroadcastSnapshots.get(roomId);
        if (previous != null && previous.equals(currentSnapshot)) {
            return;
        }
        lastBroadcastSnapshots.put(roomId, currentSnapshot);

        // top5 (공유 부분) — sorted 첫 5명.
        List<BlossomParticipantResponse> top5 = new ArrayList<>(5);
        for (int i = 0; i < Math.min(5, snapshot.participants().size()); i++) {
            top5.add(snapshot.participants().get(i));
        }

        // 각 user에게 PRIVATE 발송: 본인 정보 + top5 + (본인이 6위 이상이면 본인 row 추가)
        for (int index = 0; index < snapshot.rankedPlayers().size(); index++) {
            RankedPlayer rp = snapshot.rankedPlayers().get(index);
            BlossomSlashPlayer me = rp.player();

            List<BlossomParticipantResponse> userParticipants;
            if (index >= 5) {
                // 본인이 top5 밖 — 본인 row 추가
                userParticipants = new ArrayList<>(6);
                userParticipants.addAll(top5);
                userParticipants.add(snapshot.participants().get(index));
            } else {
                userParticipants = top5;
            }

            BlossomRankingUpdatePayload payload = BlossomRankingUpdatePayload.builder()
                    .rank(rp.rank())
                    .score(me.score())
                    .floor(me.floor())
                    .lastSuccessAt(me.lastSuccessAt())
                    .participants(userParticipants)
                    .updatedAt(snapshot.updatedAt())
                    .build();
            try {
                roomPublisher.publish(RoomPublishTask.of(PRIVATE, BLOSSOM_RANKING_UPDATE, roomId, me.userId(), payload));
            } catch (Exception e) {
                log.warn("BLOSSOM rankingUpdate publish failed. roomId={}, userId={}", roomId, me.userId(), e);
            }
        }
    }

    private RankingSnapshot buildRankingSnapshot(String roomId) {
        return buildRankingSnapshot(blossomSlashPlayerRepository.findAllByRoomId(roomId));
    }

    private RankingSnapshot buildRankingSnapshot(List<BlossomSlashPlayer> players) {
        List<BlossomSlashPlayer> sortedPlayers = players.stream()
                .sorted(Comparator
                        .comparingInt(BlossomSlashPlayer::score)
                        .reversed()
                        .thenComparing(Comparator.comparingInt(BlossomSlashPlayer::floor).reversed())
                        .thenComparing(Comparator.comparingLong(BlossomSlashPlayer::lastSuccessAt).reversed())
                        .thenComparing(BlossomSlashPlayer::nickname))
                .toList();

        List<RankedPlayer> rankedPlayers = new ArrayList<>(sortedPlayers.size());
        List<BlossomParticipantResponse> participants = new ArrayList<>(sortedPlayers.size());
        BlossomSlashPlayer previous = null;
        int currentRank = 0;

        for (int index = 0; index < sortedPlayers.size(); index++) {
            BlossomSlashPlayer player = sortedPlayers.get(index);
            if (previous == null || !sameRankingMetrics(previous, player)) {
                currentRank = index + 1;
            }
            rankedPlayers.add(new RankedPlayer(player, currentRank));
            participants.add(BlossomParticipantResponse.builder()
                    .nickname(player.nickname())
                    .score(player.score())
                    .floor(player.floor())
                    .lastSuccessAt(player.lastSuccessAt())
                    .rank(currentRank)
                    .build());
            previous = player;
        }

        return new RankingSnapshot(
                rankedPlayers,
                List.copyOf(participants),
                ZonedDateTime.now().format(DateTimeFormatter.ISO_OFFSET_DATE_TIME)
        );
    }

    private boolean sameRankingMetrics(BlossomSlashPlayer first, BlossomSlashPlayer second) {
        return first.score() == second.score()
                && first.floor() == second.floor()
                && first.lastSuccessAt() == second.lastSuccessAt();
    }

    private <T> T convertPayload(BlossomSlashSocketRequest request, Class<T> payloadType, Long userId) {
        if (request.payload() == null) {
            sendError(userId, "Payload is required.", "BLOSSOM_406");
            return null;
        }

        try {
            return jsonConverter.convert(request.payload(), payloadType);
        } catch (IllegalArgumentException exception) {
            sendError(userId, "Payload format is invalid.", "BLOSSOM_407");
            return null;
        }
    }

    private boolean validateRoomContext(String roomId, Long userId) {
        Room room = roomRepository.findById(roomId).orElse(null);
        if (room == null) {
            sendError(userId, RoomErrorType.ROOM_NOT_FOUND.getMessage(), RoomErrorType.ROOM_NOT_FOUND.getCode());
            return false;
        }

        boolean isHost = room.hostId() != null && room.hostId().equals(userId);
        if (!isHost && !roomParticipantRepository.existsBy(roomId, userId)) {
            sendError(userId, "Player is not in room.", "BLOSSOM_408");
            return false;
        }
        // 현재 게임이 PLUM_BLOSSOM_SLASH인지 검증은 RoomEventDispatcher가 GameEventHandler에 대해 수행함
        return true;
    }

    private void ensurePlayersInitialized(String roomId) {
        Instant now = Instant.now();
        for (Long participantUserId : resolveRoomUserIds(roomId)) {
            blossomSlashPlayerRepository.findByRoomIdAndUserId(roomId, participantUserId)
                    .orElseGet(() -> createPlayer(roomId, participantUserId, now));
        }
    }

    private BlossomSlashPlayer createPlayer(String roomId, Long userId, Instant now) {
        BlossomSlashPlayer player = BlossomSlashPlayer.create(userId, resolveNickname(userId), now);
        blossomSlashPlayerRepository.save(roomId, player);
        return player;
    }

    private List<Long> resolveRoomUserIds(String roomId) {
        Room room = roomRepository.findById(roomId)
                .orElseThrow(() -> new IllegalArgumentException(RoomErrorType.ROOM_NOT_FOUND.getMessage()));

        LinkedHashSet<Long> userIds = new LinkedHashSet<>();
        if (room.hostId() != null) {
            userIds.add(room.hostId());
        }

        Optional.ofNullable(redisOperator.getKeys("room:" + roomId + ":participant:*"))
                .stream()
                .flatMap(Set::stream)
                .map(this::extractUserIdFromParticipantKey)
                .filter(Optional::isPresent)
                .map(Optional::get)
                .forEach(userIds::add);

        return List.copyOf(userIds);
    }

    private Optional<Long> extractUserIdFromParticipantKey(String key) {
        int separatorIndex = key.lastIndexOf(':');
        if (separatorIndex < 0 || separatorIndex == key.length() - 1) {
            return Optional.empty();
        }

        try {
            return Optional.of(Long.parseLong(key.substring(separatorIndex + 1)));
        } catch (NumberFormatException exception) {
            log.warn("Failed to parse blossom slash participant key. key={}", key);
            return Optional.empty();
        }
    }

    private String resolveNickname(Long userId) {
        return guestRepository.findById(userId)
                .map(Guest::nickname)
                .filter(nickname -> !nickname.isBlank())
                .orElse("Player-" + userId);
    }

    private String resolveCurrentSessionId() {
        try {
            return SimpAttributesContextHolder.currentAttributes().getSessionId();
        } catch (IllegalStateException exception) {
            return null;
        }
    }

    private Long extractUserId(Principal principal) {
        if (principal == null || principal.getName() == null || principal.getName().isBlank()) {
            throw new IllegalArgumentException("Authentication is required.");
        }

        try {
            return Long.parseLong(principal.getName());
        } catch (NumberFormatException exception) {
            throw new IllegalArgumentException("Authentication principal is invalid.");
        }
    }

    private void sendError(Long userId, String message, String code) {
        if (userId == null) {
            return;
        }
        messagingTemplate.convertAndSendToUser(
                String.valueOf(userId),
                ERROR_DESTINATION,
                BlossomSlashSocketMessage.of(ERROR_TYPE, new BlossomErrorPayload(message, code))
        );
    }

    private record RankedPlayer(
            BlossomSlashPlayer player,
            int rank
    ) {
    }

    private record RankingSnapshot(
            List<RankedPlayer> rankedPlayers,
            List<BlossomParticipantResponse> participants,
            String updatedAt
    ) {
    }

    /**
     * dedup snapshot용 — (userId, rank, score, floor, lastSuccessAt) 튜플.
     * 활성 게임에서 변동 감지가 필요한 모든 필드 포함. 변동 없으면 publish skip.
     */
    private record PlayerScoreEntry(
            Long userId,
            int rank,
            int score,
            int floor,
            long lastSuccessAt
    ) {
    }
}
