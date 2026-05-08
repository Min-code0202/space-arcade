package com.ssafy.be.domain.froghop.service;

import com.ssafy.be.domain.auth.exception.AuthErrorType;
import com.ssafy.be.domain.froghop.dto.request.FrogHopEndMinigamePayload;
import com.ssafy.be.domain.froghop.dto.request.FrogHopScoreUpdatePayload;
import com.ssafy.be.domain.froghop.dto.request.FrogHopSocketRequest;
import com.ssafy.be.domain.froghop.dto.response.FrogHopErrorPayload;
import com.ssafy.be.domain.froghop.dto.response.FrogHopFinalRankingPayload;
import com.ssafy.be.domain.froghop.dto.response.FrogHopParticipantResponse;
import com.ssafy.be.domain.froghop.dto.response.FrogHopRankingUpdatePayload;
import com.ssafy.be.domain.froghop.dto.response.FrogHopSocketMessage;
import com.ssafy.be.domain.froghop.dto.response.FrogHopStartPayload;
import com.ssafy.be.domain.froghop.exception.FrogHopErrorType;
import com.ssafy.be.domain.froghop.model.FrogHopMatch;
import com.ssafy.be.domain.froghop.model.FrogHopPlayer;
import com.ssafy.be.domain.froghop.repository.FrogHopMatchRepository;
import com.ssafy.be.domain.froghop.repository.FrogHopPlayerRepository;
import com.ssafy.be.domain.froghop.util.FrogHopRedisKeys;
import com.ssafy.be.domain.room.exception.RoomErrorType;
import com.ssafy.be.domain.room.model.Room;
import com.ssafy.be.domain.room.repository.RoomParticipantRepository;
import com.ssafy.be.domain.room.repository.RoomRepository;
import com.ssafy.be.domain.room.repository.RoomTotalScoreRepository;
import com.ssafy.be.domain.room.util.RankBasedScoreCalculator;
import com.ssafy.be.domain.user.model.Guest;
import com.ssafy.be.domain.user.repository.GuestRepository;
import com.ssafy.be.global.infra.redis.RedisOperator;
import com.ssafy.be.global.response.error.BaseErrorType;
import com.ssafy.be.global.response.error.GlobalErrorType;
import com.ssafy.be.global.util.JsonConverter;
import com.ssafy.be.global.websocket.dto.RoomPublishTask;
import com.ssafy.be.global.websocket.exception.WebSocketException;
import com.ssafy.be.global.websocket.publisher.RoomPublisher;
import jakarta.annotation.PreDestroy;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.beans.factory.ObjectProvider;
import org.springframework.messaging.simp.SimpAttributesContextHolder;
import org.springframework.messaging.simp.SimpMessagingTemplate;
import org.springframework.stereotype.Service;

import java.security.Principal;
import java.time.Instant;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Set;
import java.util.concurrent.ConcurrentHashMap;
import java.util.concurrent.Executors;
import java.util.concurrent.ScheduledExecutorService;
import java.util.concurrent.ScheduledFuture;
import java.util.concurrent.ThreadLocalRandom;
import java.util.concurrent.TimeUnit;

import static com.ssafy.be.global.websocket.publisher.type.DestType.BROADCAST;
import static com.ssafy.be.global.websocket.publisher.type.DestType.PRIVATE;
import static com.ssafy.be.global.websocket.publisher.type.RoomEventType.FROG_HOP_FINAL_RANKING;
import static com.ssafy.be.global.websocket.publisher.type.RoomEventType.FROG_HOP_RANKING_UPDATE;
import static com.ssafy.be.global.websocket.publisher.type.RoomEventType.FROG_HOP_START;

@Slf4j
@RequiredArgsConstructor
@Service
public class FrogHopSocketService {
    private static final String FROG_HOP_READY = "FROG_HOP_READY";
    private static final String FROG_HOP_SCORE_UPDATE = "FROG_HOP_SCORE_UPDATE";
    private static final String END_MINIGAME = "END_MINIGAME";
    private static final String ERROR_TYPE = "FROG_HOP_ERROR";
    private static final String ERROR_DESTINATION = "/queue/errors";

    // 1500ms 주기로 라이브 랭킹 broadcast (PROTOCOL.md 권장)
    private static final long RANK_BROADCAST_INTERVAL_MS = 1500L;
    // 모든 참가자 READY 안 와도 강제로 START broadcast하는 timeout
    private static final long READY_WAIT_TIMEOUT_MS = 6000L;
    // 모든 READY 도착 시 (또는 timeout 시) START broadcast하면서
    // FE의 mount/intro 시간을 위해 약간 future로 scheduledStartAt 보정.
    private static final long READY_TO_START_BUFFER_MS = 1500L;

    private final FrogHopMatchRepository frogHopMatchRepository;
    private final FrogHopPlayerRepository frogHopPlayerRepository;
    private final FrogHopSessionRegistry frogHopSessionRegistry;
    private final RoomRepository roomRepository;
    private final RoomParticipantRepository roomParticipantRepository;
    private final GuestRepository guestRepository;
    private final RedisOperator redisOperator;
    private final JsonConverter jsonConverter;
    private final SimpMessagingTemplate messagingTemplate;
    private final RoomPublisher roomPublisher;
    private final RoomTotalScoreRepository roomTotalScoreRepository;
    private final ObjectProvider<com.ssafy.be.domain.froghop.service.FrogHopHandler> handlerProvider;

    private final ScheduledExecutorService broadcastExecutor = Executors.newScheduledThreadPool(2);
    private final ConcurrentHashMap<String, ScheduledFuture<?>> rankingTasks = new ConcurrentHashMap<>();
    private final ConcurrentHashMap<String, ScheduledFuture<?>> readyTimeoutTasks = new ConcurrentHashMap<>();
    private final ConcurrentHashMap<String, List<PlayerScoreEntry>> lastBroadcastSnapshots = new ConcurrentHashMap<>();
    // 매치당 START가 1번만 발화되도록 가드 (handler.start 후 READY 또는 timeout 중 먼저 도달한 경로)
    private final Set<String> startBroadcasted = ConcurrentHashMap.newKeySet();

    public void handle(FrogHopSocketRequest request, String roomId, Principal principal) {
        handle(request, roomId, principal, resolveCurrentSessionId());
    }

    public void handle(FrogHopSocketRequest request, String roomId, Principal principal, String sessionId) {
        Long userId = null;
        String requestType = request != null ? request.type() : null;

        try {
            if (requestType == null || requestType.isBlank()) {
                userId = extractUserId(principal);
                sendError(userId, FrogHopErrorType.INVALID_MESSAGE_TYPE);
                return;
            }

            userId = extractUserId(principal);
            validateRoomContext(roomId, userId);
            frogHopSessionRegistry.bind(sessionId, roomId, userId);

            Room room = roomRepository.findById(roomId).orElse(null);
            if (room != null) {
                ensurePlayersInitialized(roomId);
            }

            switch (requestType) {
                case FROG_HOP_READY -> handleReady(roomId, userId);
                case FROG_HOP_SCORE_UPDATE -> handleScoreUpdate(roomId, userId, request);
                case END_MINIGAME -> handleGameEnd(roomId, userId, request);
                default -> throw new WebSocketException(FrogHopErrorType.INVALID_MESSAGE_TYPE);
            }
        } catch (WebSocketException exception) {
            sendError(userId, exception.getErrorType());
        } catch (Exception exception) {
            log.error("Unexpected frog hop socket error. roomId={}, userId={}, type={}", roomId, userId, requestType, exception);
            sendError(userId, GlobalErrorType.INTERNAL_SERVER_ERROR);
        }
    }

    public void handleDisconnect(String sessionId) {
        FrogHopSessionRegistry.SessionBinding binding = frogHopSessionRegistry.remove(sessionId);
        if (binding == null || frogHopSessionRegistry.hasActiveSession(binding.roomId(), binding.userId())) {
            return;
        }

        frogHopPlayerRepository.findByRoomIdAndUserId(binding.roomId(), binding.userId())
                .ifPresent(player -> {
                    frogHopPlayerRepository.save(binding.roomId(), player.markDisconnected(Instant.now()));
                    publishRankingUpdate(binding.roomId());
                    tryAutoComplete(binding.roomId());
                });
    }

    @PreDestroy
    public void shutdown() {
        broadcastExecutor.shutdownNow();
    }

    public void initializePlayers(Room room) {
        ensurePlayersInitialized(room.roomId());
    }

    /**
     * Handler.start에서 호출. Match를 생성하고
     *  1) READY timeout 스케줄러 등록
     *  2) ranking broadcast 스케줄러 등록
     *  - 모든 참가자의 READY가 도착하면 startBroadcastIfReady에서 START broadcast.
     *  - timeout 만료 시 강제 START broadcast.
     */
    public void startMatch(Room room, long scheduledStartAt) {
        String roomId = room.roomId();

        // Match 생성 (멱등). seed는 매 매치 다른 uint32.
        ensureMatch(roomId, scheduledStartAt);

        // READY timeout 등록 (멱등 — 이미 등록돼 있으면 무시)
        readyTimeoutTasks.computeIfAbsent(roomId, ignored ->
                broadcastExecutor.schedule(() -> {
                    try {
                        log.info("[FROG_HOP] READY wait timeout fired. roomId={}", roomId);
                        startBroadcastIfReady(roomId, true);
                    } catch (Exception exception) {
                        log.error("Failed to handle frog hop ready timeout. roomId={}", roomId, exception);
                    }
                }, READY_WAIT_TIMEOUT_MS, TimeUnit.MILLISECONDS));

        // ranking broadcast 스케줄러 등록 (멱등)
        rankingTasks.computeIfAbsent(roomId, ignored ->
                broadcastExecutor.scheduleAtFixedRate(() -> {
                    try {
                        publishRankingUpdate(roomId);
                        tryAutoComplete(roomId);
                    } catch (Exception exception) {
                        log.error("Failed to publish frog hop ranking. roomId={}", roomId, exception);
                    }
                }, RANK_BROADCAST_INTERVAL_MS, RANK_BROADCAST_INTERVAL_MS, TimeUnit.MILLISECONDS));

        // READY가 이미 다 와있을 가능성도 있으니 검사
        startBroadcastIfReady(roomId, false);
    }

    public boolean finalizeMatch(Room room) {
        String roomId = room.roomId();
        FrogHopMatch match = frogHopMatchRepository.findByRoomId(roomId).orElse(null);
        if (match == null || match.finalRankingPublished()) {
            return false;
        }

        frogHopMatchRepository.save(match.publishFinalRanking(Instant.now()));

        List<FrogHopPlayer> players = frogHopPlayerRepository.findAllByRoomId(roomId);

        // 누적 점수 반영
        increaseTotalScore(room, players);

        // 최종 랭킹 PRIVATE 발송 — 같은 rankings 배열을 모든 사용자에게.
        List<FrogHopParticipantResponse> rankings = buildRankings(players);
        FrogHopFinalRankingPayload payload = FrogHopFinalRankingPayload.builder()
                .rankings(rankings)
                .build();

        for (Long userId : resolveRoomUserIds(roomId)) {
            roomPublisher.publish(RoomPublishTask.of(PRIVATE, FROG_HOP_FINAL_RANKING, roomId, userId, payload));
        }

        // 마지막 랭킹 1회 강제 broadcast (정적 상태에서도 FE가 최신 받게)
        lastBroadcastSnapshots.remove(roomId);
        publishRankingUpdate(roomId);

        // 스케줄러 정리
        cancelTask(rankingTasks.remove(roomId));
        cancelTask(readyTimeoutTasks.remove(roomId));
        startBroadcasted.remove(roomId);
        lastBroadcastSnapshots.remove(roomId);

        // Redis 정리
        cleanupRedis(roomId);

        return true;
    }

    private void cancelTask(ScheduledFuture<?> task) {
        if (task != null) {
            task.cancel(false);
        }
    }

    private void tryAutoComplete(String roomId) {
        FrogHopMatch match = frogHopMatchRepository.findByRoomId(roomId).orElse(null);
        if (match == null || match.finalRankingPublished()) {
            return;
        }

        List<FrogHopPlayer> players = frogHopPlayerRepository.findAllByRoomId(roomId);
        if (players.isEmpty()) {
            return;
        }

        List<Long> expectedUserIds = resolveRoomUserIds(roomId);
        boolean completed = expectedUserIds.stream()
                .map(userId -> players.stream().filter(player -> player.userId().equals(userId)).findFirst())
                .allMatch(optionalPlayer -> optionalPlayer.isPresent() &&
                        (optionalPlayer.get().finished() || optionalPlayer.get().disconnected()));

        if (!completed) {
            return;
        }

        Room room = roomRepository.findById(roomId).orElse(null);
        if (room == null) {
            return;
        }

        handlerProvider.getObject().end(room);
    }

    private void cleanupRedis(String roomId) {
        redisOperator.delete(FrogHopRedisKeys.getMatchKey(roomId));
        Set<String> keys = redisOperator.getKeys(FrogHopRedisKeys.getPlayerKeyPattern(roomId));
        if (keys != null) {
            keys.forEach(redisOperator::delete);
        }
    }

    private void increaseTotalScore(Room room, List<FrogHopPlayer> players) {
        String roomId = room.roomId();
        List<FrogHopPlayer> sorted = players.stream()
                .sorted(Comparator.comparingInt(FrogHopPlayer::bestScore).reversed())
                .toList();

        int n = roomParticipantRepository.findAll(roomId).size();
        RankBasedScoreCalculator.compute(sorted, FrogHopPlayer::bestScore, n)
                .forEach(r -> roomTotalScoreRepository.save(roomId, r.entry().userId(), r.rankBasedScore()));
    }

    private void handleReady(String roomId, Long userId) {
        Instant now = Instant.now();
        FrogHopPlayer player = frogHopPlayerRepository.findByRoomIdAndUserId(roomId, userId)
                .orElseGet(() -> createPlayer(roomId, userId, now));

        if (!player.ready()) {
            frogHopPlayerRepository.save(roomId, player.markReady(now));
        }
        startBroadcastIfReady(roomId, false);
    }

    private void handleScoreUpdate(String roomId, Long userId, FrogHopSocketRequest request) {
        FrogHopScoreUpdatePayload payload = convertPayload(request, FrogHopScoreUpdatePayload.class);
        Instant now = Instant.now();

        FrogHopPlayer current = frogHopPlayerRepository.findByRoomIdAndUserId(roomId, userId)
                .orElseGet(() -> createPlayer(roomId, userId, now));

        if (current.finished()) {
            return;
        }

        // 검증: bestScore = row * 10 (PROTOCOL.md 점수 룰).
        // FE가 어긋난 값을 보내면 BE가 안전하게 row*10으로 보정.
        int incomingRow = Math.max(0, payload.row());
        int incomingBest = Math.max(0, payload.bestScore());
        int validatedBest = incomingBest;
        int expectedBestFromRow = incomingRow * 10;
        // bestScore가 row*10 룰을 위반하면 더 작은 값으로 보정 (점수 부풀리기 방지).
        // (row가 더 클 수도 있어 expectedBestFromRow 채택.)
        if (incomingBest > expectedBestFromRow) {
            validatedBest = expectedBestFromRow;
        }

        FrogHopPlayer updated = current.updateLiveScore(
                Math.max(0, payload.score()),
                validatedBest,
                incomingRow,
                now
        );
        frogHopPlayerRepository.save(roomId, updated);
    }

    private void handleGameEnd(String roomId, Long userId, FrogHopSocketRequest request) {
        FrogHopEndMinigamePayload payload = convertPayload(request, FrogHopEndMinigamePayload.class);
        Instant now = Instant.now();

        FrogHopPlayer current = frogHopPlayerRepository.findByRoomIdAndUserId(roomId, userId)
                .orElseGet(() -> createPlayer(roomId, userId, now));

        FrogHopPlayer finished = current.finish(Math.max(0, payload.score()), now);
        frogHopPlayerRepository.save(roomId, finished);

        publishRankingUpdate(roomId);
        tryAutoComplete(roomId);
    }

    private FrogHopMatch ensureMatch(String roomId, long scheduledStartAt) {
        return frogHopMatchRepository.findByRoomId(roomId)
                .orElseGet(() -> {
                    Instant now = Instant.now();
                    FrogHopMatch match = FrogHopMatch.create(
                            roomId,
                            now,
                            ThreadLocalRandom.current().nextInt(1, Integer.MAX_VALUE)
                    ).markStarted(Instant.ofEpochMilli(scheduledStartAt));
                    frogHopMatchRepository.save(match);
                    return match;
                });
    }

    /**
     * 모든 참가자가 ready=true이거나, force=true(timeout 발화)이면 START broadcast.
     * startBroadcasted 가드로 매치당 1회만.
     */
    private void startBroadcastIfReady(String roomId, boolean force) {
        if (startBroadcasted.contains(roomId)) {
            return;
        }
        FrogHopMatch match = frogHopMatchRepository.findByRoomId(roomId).orElse(null);
        if (match == null) {
            return;
        }

        if (!force) {
            List<Long> expectedUserIds = resolveRoomUserIds(roomId);
            if (expectedUserIds.isEmpty()) {
                return;
            }

            List<FrogHopPlayer> players = frogHopPlayerRepository.findAllByRoomId(roomId);
            boolean allReady = expectedUserIds.stream()
                    .map(userId -> players.stream().filter(player -> player.userId().equals(userId)).findFirst())
                    .allMatch(p -> p.isPresent() && (p.get().ready() || p.get().disconnected()));
            if (!allReady) {
                return;
            }
        }

        if (!startBroadcasted.add(roomId)) {
            return;
        }

        // FE mount/intro 여유를 위해 future scheduledStartAt 보정.
        // (단, 이미 future이면 그대로 사용 — GameService가 +7s로 보낸 값.)
        long now = System.currentTimeMillis();
        long scheduledStartAt = match.scheduledStartAt() != null
                ? match.scheduledStartAt().toEpochMilli()
                : now + READY_TO_START_BUFFER_MS;
        if (scheduledStartAt <= now) {
            scheduledStartAt = now + READY_TO_START_BUFFER_MS;
        }

        FrogHopMatch refreshed = match.markStarted(Instant.ofEpochMilli(scheduledStartAt));
        frogHopMatchRepository.save(refreshed);

        FrogHopStartPayload payload = FrogHopStartPayload.from(refreshed);
        roomPublisher.publish(RoomPublishTask.of(BROADCAST, FROG_HOP_START, roomId, null, payload));

        // READY timeout 더 이상 필요 없음 — 정리.
        cancelTask(readyTimeoutTasks.remove(roomId));
    }

    /**
     * 재접속한 사용자에게 PRIVATE FROG_HOP_START 재발행. 활성 Match 없으면 false.
     */
    public boolean publishStartPrivateForResync(String roomId, Long userId) {
        FrogHopMatch match = frogHopMatchRepository.findByRoomId(roomId).orElse(null);
        if (match == null || !match.started()) {
            return false;
        }
        FrogHopStartPayload payload = FrogHopStartPayload.from(match);
        roomPublisher.publish(RoomPublishTask.of(PRIVATE, FROG_HOP_START, roomId, userId, payload));
        return true;
    }

    private void publishRankingUpdate(String roomId) {
        List<FrogHopPlayer> players = frogHopPlayerRepository.findAllByRoomId(roomId);
        if (players.isEmpty()) {
            return;
        }
        List<FrogHopParticipantResponse> rankings = buildRankings(players);
        if (rankings.isEmpty()) {
            return;
        }

        // 직전 broadcast와 동일한 (userId, score, rank) 조합이면 skip
        List<PlayerScoreEntry> currentEntries = new ArrayList<>(rankings.size());
        // top10 기준으로 비교 — players와 rankings는 nickname + rank + score만 노출하므로
        // 동질성 비교를 위해 정렬된 player list로 entries를 만든다.
        List<FrogHopPlayer> sorted = sortForRanking(players);
        for (int i = 0; i < sorted.size() && i < 10; i++) {
            FrogHopPlayer p = sorted.get(i);
            currentEntries.add(new PlayerScoreEntry(p.userId(), p.bestScore(), i + 1));
        }
        List<PlayerScoreEntry> previous = lastBroadcastSnapshots.get(roomId);
        if (previous != null && previous.equals(currentEntries)) {
            return;
        }
        lastBroadcastSnapshots.put(roomId, currentEntries);

        FrogHopRankingUpdatePayload payload = FrogHopRankingUpdatePayload.builder()
                .rankings(rankings)
                .build();
        roomPublisher.publish(RoomPublishTask.of(BROADCAST, FROG_HOP_RANKING_UPDATE, roomId, null, payload));
    }

    /**
     * top10 랭킹 응답 빌드. bestScore 내림차순, 동점은 finishedAt 빠름 → userId.
     */
    private List<FrogHopParticipantResponse> buildRankings(List<FrogHopPlayer> players) {
        List<FrogHopPlayer> sorted = sortForRanking(players);
        List<FrogHopParticipantResponse> result = new ArrayList<>();
        for (int i = 0; i < sorted.size() && i < 10; i++) {
            FrogHopPlayer p = sorted.get(i);
            result.add(FrogHopParticipantResponse.of(p.nickname(), i + 1, p.bestScore()));
        }
        return result;
    }

    private List<FrogHopPlayer> sortForRanking(List<FrogHopPlayer> players) {
        return players.stream()
                .sorted(Comparator
                        .comparingInt(FrogHopPlayer::bestScore).reversed()
                        .thenComparing((FrogHopPlayer p) -> p.finishedAt() != null ? p.finishedAt() : p.lastUpdatedAt(),
                                Comparator.nullsLast(Comparator.naturalOrder()))
                        .thenComparing(FrogHopPlayer::userId))
                .toList();
    }

    private void validateRoomContext(String roomId, Long userId) {
        Room room = roomRepository.findById(roomId)
                .orElseThrow(() -> new WebSocketException(RoomErrorType.ROOM_NOT_FOUND));

        boolean isHost = room.hostId() != null && room.hostId().equals(userId);
        if (!isHost && !roomParticipantRepository.existsBy(roomId, userId)) {
            throw new WebSocketException(FrogHopErrorType.PLAYER_NOT_IN_ROOM);
        }
    }

    private void ensurePlayersInitialized(String roomId) {
        Instant now = Instant.now();
        for (Long participantUserId : resolveRoomUserIds(roomId)) {
            frogHopPlayerRepository.findByRoomIdAndUserId(roomId, participantUserId)
                    .orElseGet(() -> createPlayer(roomId, participantUserId, now));
        }
    }

    private FrogHopPlayer createPlayer(String roomId, Long userId, Instant now) {
        FrogHopPlayer player = FrogHopPlayer.create(userId, resolveNickname(userId), now);
        frogHopPlayerRepository.save(roomId, player);
        return player;
    }

    private List<Long> resolveRoomUserIds(String roomId) {
        Room room = roomRepository.findById(roomId)
                .orElseThrow(() -> new WebSocketException(RoomErrorType.ROOM_NOT_FOUND));

        Set<Long> userIds = new LinkedHashSet<>();
        if (room.hostId() != null) {
            userIds.add(room.hostId());
        }

        Set<String> participantKeys = redisOperator.getKeys("room:" + roomId + ":participant:*");
        if (participantKeys != null) {
            participantKeys.stream()
                    .map(this::extractUserIdFromParticipantKey)
                    .filter(java.util.Optional::isPresent)
                    .map(java.util.Optional::get)
                    .forEach(userIds::add);
        }

        return List.copyOf(userIds);
    }

    private java.util.Optional<Long> extractUserIdFromParticipantKey(String key) {
        int separatorIndex = key.lastIndexOf(':');
        if (separatorIndex < 0 || separatorIndex == key.length() - 1) {
            return java.util.Optional.empty();
        }

        try {
            return java.util.Optional.of(Long.parseLong(key.substring(separatorIndex + 1)));
        } catch (NumberFormatException exception) {
            log.warn("Failed to parse participant key for frog hop. key={}", key);
            return java.util.Optional.empty();
        }
    }

    private String resolveNickname(Long userId) {
        return guestRepository.findById(userId)
                .map(Guest::nickname)
                .filter(nickname -> !nickname.isBlank())
                .orElse("Player-" + userId);
    }

    private <T> T convertPayload(FrogHopSocketRequest request, Class<T> payloadType) {
        if (request.payload() == null) {
            throw new WebSocketException(FrogHopErrorType.INVALID_PAYLOAD);
        }

        try {
            return jsonConverter.convert(request.payload(), payloadType);
        } catch (IllegalArgumentException exception) {
            throw new WebSocketException(FrogHopErrorType.INVALID_PAYLOAD);
        }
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
            throw new WebSocketException(AuthErrorType.FAILED_AUTHENTICATION);
        }

        try {
            return Long.parseLong(principal.getName());
        } catch (NumberFormatException exception) {
            throw new WebSocketException(AuthErrorType.FAILED_AUTHENTICATION);
        }
    }

    private void sendError(Long userId, BaseErrorType errorType) {
        if (userId == null || errorType == null) {
            return;
        }

        messagingTemplate.convertAndSendToUser(
                String.valueOf(userId),
                ERROR_DESTINATION,
                FrogHopSocketMessage.of(
                        ERROR_TYPE,
                        new FrogHopErrorPayload(errorType.getMessage(), errorType.getCode())
                )
        );
    }

    private record PlayerScoreEntry(
            Long userId,
            int score,
            int rank
    ) {
    }
}
