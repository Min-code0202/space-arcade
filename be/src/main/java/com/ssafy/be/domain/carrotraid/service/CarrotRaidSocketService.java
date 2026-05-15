package com.ssafy.be.domain.carrotraid.service;

import com.ssafy.be.domain.auth.exception.AuthErrorType;
import com.ssafy.be.domain.carrotraid.dto.request.CarrotRaidSocketRequest;
import com.ssafy.be.domain.carrotraid.dto.request.EndMinigamePayload;
import com.ssafy.be.domain.carrotraid.dto.request.ScoreUpdateMinigamePayload;
import com.ssafy.be.domain.carrotraid.dto.response.CarrotErrorPayload;
import com.ssafy.be.domain.carrotraid.dto.response.CarrotRaidSocketMessage;
import com.ssafy.be.domain.carrotraid.dto.response.MinigameParticipantResponse;
import com.ssafy.be.domain.carrotraid.dto.response.MinigameRankingPayload;
import com.ssafy.be.domain.carrotraid.dto.response.MinigameRankingUpdatePayload;
import com.ssafy.be.domain.carrotraid.dto.response.StartMinigamePayload;
import com.ssafy.be.domain.carrotraid.exception.CarrotRaidErrorType;
import com.ssafy.be.domain.carrotraid.model.CarrotRaidMatch;
import com.ssafy.be.domain.carrotraid.model.CarrotRaidPlayer;
import com.ssafy.be.domain.carrotraid.repository.CarrotRaidMatchRepository;
import com.ssafy.be.domain.carrotraid.repository.CarrotRaidPlayerRepository;
import com.ssafy.be.domain.carrotraid.util.CarrotRaidRedisKeys;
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
import static com.ssafy.be.global.websocket.publisher.type.RoomEventType.CARROT_FINAL_RANKING;
import static com.ssafy.be.global.websocket.publisher.type.RoomEventType.CARROT_RANKING_UPDATE;
import static com.ssafy.be.global.websocket.publisher.type.RoomEventType.CARROT_START;

@Slf4j
@RequiredArgsConstructor
@Service
public class CarrotRaidSocketService {
    private static final String CARROT_READY = "CARROT_READY";
    private static final String CARROT_SCORE_UPDATE = "CARROT_SCORE_UPDATE";
    private static final String END_MINIGAME = "END_MINIGAME";
    private static final String ERROR_TYPE = "CARROT_ERROR";
    private static final String ERROR_DESTINATION = "/queue/errors";
    // 1500ms 주기 — 모든 미니게임 통일 (100명 매치 부하 통일 정책).
    // ranking 변경 즉시감은 줄어들지만 게임 종료/disconnect 이벤트는 즉시발사로 보완.
    private static final long RANK_BROADCAST_INTERVAL_MS = 1500L;
    // scheduledStartAt 자체는 GameService.MATCH_START_DELAY_SECONDS로 단일 소스 관리되어
    // handler.start(room, scheduledStartAt) 인자로 전달된다. 자체 MATCH_START_DELAY 상수는 제거.

    private final CarrotRaidMatchRepository carrotRaidMatchRepository;
    private final CarrotRaidPlayerRepository carrotRaidPlayerRepository;
    private final CarrotRaidSessionRegistry carrotRaidSessionRegistry;
    private final RoomRepository roomRepository;
    private final RoomParticipantRepository roomParticipantRepository;
    private final GuestRepository guestRepository;
    private final RedisOperator redisOperator;
    private final JsonConverter jsonConverter;
    private final SimpMessagingTemplate messagingTemplate;
    private final RoomPublisher roomPublisher;
    private final RoomTotalScoreRepository roomTotalScoreRepository;
    private final ObjectProvider<CarrotRaidHandler> handlerProvider;

    private final ScheduledExecutorService broadcastExecutor = Executors.newScheduledThreadPool(1);
    private final ConcurrentHashMap<String, ScheduledFuture<?>> rankingTasks = new ConcurrentHashMap<>();
    private final ConcurrentHashMap<String, List<PlayerScoreEntry>> lastBroadcastSnapshots = new ConcurrentHashMap<>();

    public void handle(CarrotRaidSocketRequest request, String roomId, Principal principal) {
        handle(request, roomId, principal, resolveCurrentSessionId());
    }

    public void handle(CarrotRaidSocketRequest request, String roomId, Principal principal, String sessionId) {
        Long userId = null;
        String requestType = request != null ? request.type() : null;

        try {
            if (requestType == null || requestType.isBlank()) {
                userId = extractUserId(principal);
                sendError(userId, CarrotRaidErrorType.INVALID_MESSAGE_TYPE);
                return;
            }

            userId = extractUserId(principal);
            validateRoomContext(roomId, userId);
            carrotRaidSessionRegistry.bind(sessionId, roomId, userId);

            // 핸들러 init/start가 정상 호출되어 Match가 이미 생성된 상태를 가정.
            // Match가 없는 비정상 race는 곧 startMatch가 호출될 것이므로 이번 메시지는 그냥 처리 진행.
            Room room = roomRepository.findById(roomId).orElse(null);
            if (room != null) {
                initializePlayers(room);
            }

            switch (requestType) {
                case CARROT_READY -> handleReady(roomId, userId);
                case CARROT_SCORE_UPDATE -> handleScoreUpdate(roomId, userId, request);
                case END_MINIGAME -> handleGameEnd(roomId, userId, request);
                default -> throw new WebSocketException(CarrotRaidErrorType.INVALID_MESSAGE_TYPE);
            }
        } catch (WebSocketException exception) {
            sendError(userId, exception.getErrorType());
        } catch (Exception exception) {
            log.error("Unexpected carrot raid socket error. roomId={}, userId={}, type={}", roomId, userId, requestType, exception);
            sendError(userId, GlobalErrorType.INTERNAL_SERVER_ERROR);
        }
    }

    public void handleDisconnect(String sessionId) {
        CarrotRaidSessionRegistry.SessionBinding binding = carrotRaidSessionRegistry.remove(sessionId);
        if (binding == null || carrotRaidSessionRegistry.hasActiveSession(binding.roomId(), binding.userId())) {
            return;
        }

        carrotRaidPlayerRepository.findByRoomIdAndUserId(binding.roomId(), binding.userId())
                .ifPresent(player -> {
                    carrotRaidPlayerRepository.save(binding.roomId(), player.markDisconnected(Instant.now()));
                    publishRankingUpdate(binding.roomId());
                    tryAutoComplete(binding.roomId());
                });
    }

    @PreDestroy
    public void shutdown() {
        broadcastExecutor.shutdownNow();
    }

    /**
     * 플레이어 entity만 초기화. Match는 startMatch(scheduledStartAt) 호출 시 생성된다 (단일 소스 원칙).
     */
    public void initializePlayers(Room room) {
        ensurePlayersInitialized(room.roomId());
    }

    private void handleReady(String roomId, Long userId) {
        // CARROT_READY는 BE에서 무시 (BROADCAST + 절대시간 패턴으로 통일됨).
        // CARROT_START는 startMatch()에서 BROADCAST로 발행.
    }

    /**
     * Match를 생성(scheduledStartAt 사용)하고 CARROT_START를 BROADCAST로 발행.
     * computeIfAbsent로 ranking 태스크 등록 1회 + START broadcast 1회만 발화 (멱등).
     */
    public void startMatch(Room room, long scheduledStartAt) {
        String roomId = room.roomId();
        ensureMatch(roomId, scheduledStartAt);

        // BROADCAST + 절대시간 패턴: 첫 호출 시 CARROT_START broadcast (computeIfAbsent로 1회만)
        boolean[] firstCall = {false};
        rankingTasks.computeIfAbsent(roomId, ignored -> {
            firstCall[0] = true;
            return broadcastExecutor.scheduleAtFixedRate(
                () -> {
                    try {
                        publishRankingUpdate(roomId);
                        tryAutoComplete(roomId);
                    } catch (Exception exception) {
                        log.error("Failed to publish carrot raid ranking. roomId={}", roomId, exception);
                    }
                },
                RANK_BROADCAST_INTERVAL_MS,
                RANK_BROADCAST_INTERVAL_MS,
                TimeUnit.MILLISECONDS
            );
        });
        if (firstCall[0]) {
            // 첫 startMatch에서 BROADCAST CARROT_START
            carrotRaidMatchRepository.findByRoomId(roomId)
                    .ifPresent(match -> publishStart(roomId, match));
        }
    }

    /**
     * scheduledStartAt(GameService 단일 소스, epoch ms)을 사용해 Match 생성. 멱등.
     */
    private CarrotRaidMatch ensureMatch(String roomId, long scheduledStartAt) {
        return carrotRaidMatchRepository.findByRoomId(roomId)
                .orElseGet(() -> {
                    Instant now = Instant.now();
                    CarrotRaidMatch match = CarrotRaidMatch.create(
                            roomId,
                            now,
                            Instant.ofEpochMilli(scheduledStartAt),
                            ThreadLocalRandom.current().nextInt(1, Integer.MAX_VALUE)
                    );
                    carrotRaidMatchRepository.save(match);
                    return match;
                });
    }

    public boolean finalizeMatch(Room room) {
        String roomId = room.roomId();
        CarrotRaidMatch match = carrotRaidMatchRepository.findByRoomId(roomId).orElse(null);
        if (match == null || match.finalRankingPublished()) {
            return false;
        }

        carrotRaidMatchRepository.save(match.publishFinalRanking(Instant.now()));

        List<CarrotRaidPlayer> players = carrotRaidPlayerRepository.findAllByRoomId(roomId);

        // 누적 점수 반영 (게임당 1회): 순위 기반 (참가자 수 - rank + 1), competition ranking
        increaseTotalScore(room, players);

        // 최종 랭킹 private 전달
        RankingSnapshot snapshot = buildRankingSnapshot(roomId);
        for (RankedPlayer rankedPlayer : snapshot.rankedPlayers()) {
            MinigameRankingPayload payload = MinigameRankingPayload.builder()
                    .rank(String.valueOf(rankedPlayer.rank()))
                    .score(String.valueOf(rankedPlayer.player().score()))
                    .participants(snapshot.topParticipants())
                    .build();
            roomPublisher.publish(RoomPublishTask.of(PRIVATE, CARROT_FINAL_RANKING, roomId, rankedPlayer.player().userId(), payload));
        }

        // 점수 변동 없는 솔로/빠른 종료 케이스에서 publishRankingUpdate의 skip-equals 가드 때문에
        // FE가 CARROT_RANKING_UPDATE를 한 번도 못 받는 버그 방어.
        // ranking 스케줄러 종료 전에 dedup snapshot 비우고 마지막 1회 강제 broadcast.
        lastBroadcastSnapshots.remove(roomId);
        publishRankingUpdate(roomId);

        // broadcast 스케줄러 종료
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
        CarrotRaidMatch match = carrotRaidMatchRepository.findByRoomId(roomId).orElse(null);
        if (match == null || match.finalRankingPublished()) {
            return;
        }

        List<CarrotRaidPlayer> players = carrotRaidPlayerRepository.findAllByRoomId(roomId);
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

        // 핸들러를 통해 종료 → finalizeMatch + GameEndedEvent
        handlerProvider.getObject().end(room);
    }

    private void cleanupRedis(String roomId) {
        redisOperator.delete(CarrotRaidRedisKeys.getMatchKey(roomId));
        Set<String> keys = redisOperator.getKeys(CarrotRaidRedisKeys.getPlayerKeyPattern(roomId));
        if (keys != null) {
            keys.forEach(redisOperator::delete);
        }
    }

    /**
     * 누적 점수 반영: 1224 ranking + N - rank + 1 변환은 RankBasedScoreCalculator가 담당.
     * 동점자는 같은 raw score를 갖고 같은 가산 점수를 받음.
     */
    private void increaseTotalScore(Room room, List<CarrotRaidPlayer> players) {
        String roomId = room.roomId();
        List<CarrotRaidPlayer> sorted = players.stream()
                .sorted(Comparator.comparingInt(CarrotRaidPlayer::score).reversed())
                .toList();

        // room.participantCount()는 호스트 중복 카운트 버그 → 실제 등록된 참가자 수로 직접 계산
        int n = roomParticipantRepository.findAll(roomId).size();
        RankBasedScoreCalculator.compute(sorted, CarrotRaidPlayer::score, n)
                .forEach(r -> roomTotalScoreRepository.save(roomId, r.entry().userId(), r.rankBasedScore()));
    }

    private void handleScoreUpdate(String roomId, Long userId, CarrotRaidSocketRequest request) {
        ScoreUpdateMinigamePayload payload = convertPayload(request, ScoreUpdateMinigamePayload.class);
        Instant now = Instant.now();
        Instant clientSentAt = parseInstant(payload.sentAt());

        CarrotRaidPlayer currentPlayer = carrotRaidPlayerRepository.findByRoomIdAndUserId(roomId, userId)
                .orElseGet(() -> createPlayer(roomId, userId, now));

        if (currentPlayer.finished() || isStale(currentPlayer.lastClientSentAt(), clientSentAt)) {
            return;
        }

        CarrotRaidPlayer updatedPlayer = currentPlayer.updateLiveScore(
                Math.max(0, payload.score()),
                Math.max(0, payload.combo()),
                now,
                clientSentAt
        );
        carrotRaidPlayerRepository.save(roomId, updatedPlayer);
    }

    private void handleGameEnd(String roomId, Long userId, CarrotRaidSocketRequest request) {
        EndMinigamePayload payload = convertPayload(request, EndMinigamePayload.class);
        Instant now = Instant.now();

        CarrotRaidPlayer currentPlayer = carrotRaidPlayerRepository.findByRoomIdAndUserId(roomId, userId)
                .orElseGet(() -> createPlayer(roomId, userId, now));

        CarrotRaidPlayer finishedPlayer = currentPlayer.finish(Math.max(0, payload.score()), now, currentPlayer.lastClientSentAt());
        carrotRaidPlayerRepository.save(roomId, finishedPlayer);

        // 라이브 ranking은 1.5s scheduler에 위임 (모든 미니게임 통일 정책).
        // 마지막 player의 finish는 tryAutoComplete → finalizeMatch의 강제 broadcast로 반영됨.
        tryAutoComplete(roomId);
    }

    private void validateRoomContext(String roomId, Long userId) {
        Room room = roomRepository.findById(roomId)
                .orElseThrow(() -> new WebSocketException(RoomErrorType.ROOM_NOT_FOUND));

        boolean isHost = room.hostId() != null && room.hostId().equals(userId);
        if (!isHost && !roomParticipantRepository.existsBy(roomId, userId)) {
            throw new WebSocketException(CarrotRaidErrorType.PLAYER_NOT_IN_ROOM);
        }
        // 현재 게임이 CARROT_RAID인지 검증은 RoomEventDispatcher가 GameEventHandler에 대해 수행함
    }

    private void ensurePlayersInitialized(String roomId) {
        Instant now = Instant.now();
        for (Long participantUserId : resolveRoomUserIds(roomId)) {
            carrotRaidPlayerRepository.findByRoomIdAndUserId(roomId, participantUserId)
                    .orElseGet(() -> createPlayer(roomId, participantUserId, now));
        }
    }

    private CarrotRaidPlayer createPlayer(String roomId, Long userId, Instant now) {
        CarrotRaidPlayer player = CarrotRaidPlayer.create(userId, resolveNickname(userId), now);
        carrotRaidPlayerRepository.save(roomId, player);
        return player;
    }

    private void publishStart(String roomId, CarrotRaidMatch match) {
        StartMinigamePayload payload = StartMinigamePayload.from(match);
        roomPublisher.publish(RoomPublishTask.of(BROADCAST, CARROT_START, roomId, null, payload));
    }

    /**
     * 재접속한 사용자에게 PRIVATE CARROT_START 재발행. 활성 Match 없으면 false.
     */
    public boolean publishStartPrivateForResync(String roomId, Long userId) {
        CarrotRaidMatch match = carrotRaidMatchRepository.findByRoomId(roomId).orElse(null);
        if (match == null) return false;
        StartMinigamePayload payload = StartMinigamePayload.from(match);
        roomPublisher.publish(RoomPublishTask.of(
                com.ssafy.be.global.websocket.publisher.type.DestType.PRIVATE,
                CARROT_START, roomId, userId, payload));
        return true;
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

        for (RankedPlayer rankedPlayer : snapshot.rankedPlayers()) {
            MinigameRankingUpdatePayload payload = MinigameRankingUpdatePayload.builder()
                    .rank(String.valueOf(rankedPlayer.rank()))
                    .score(String.valueOf(rankedPlayer.player().score()))
                    .participants(snapshot.topParticipants())
                    .updatedAt(snapshot.updatedAt().toString())
                    .build();
            roomPublisher.publish(RoomPublishTask.of(PRIVATE, CARROT_RANKING_UPDATE, roomId, rankedPlayer.player().userId(), payload));
        }
    }

    private RankingSnapshot buildRankingSnapshot(String roomId) {
        List<CarrotRaidPlayer> sortedPlayers = carrotRaidPlayerRepository.findAllByRoomId(roomId).stream()
                .sorted(Comparator
                        .comparingInt(CarrotRaidPlayer::score)
                        .reversed()
                        .thenComparing(this::rankingReferenceTime, Comparator.nullsLast(Comparator.naturalOrder()))
                        .thenComparing(CarrotRaidPlayer::userId))
                .toList();

        List<RankedPlayer> rankedPlayers = new ArrayList<>(sortedPlayers.size());
        List<MinigameParticipantResponse> topParticipants = new ArrayList<>();
        for (int index = 0; index < sortedPlayers.size(); index++) {
            CarrotRaidPlayer player = sortedPlayers.get(index);
            int rank = index + 1;
            rankedPlayers.add(new RankedPlayer(player, rank));
            if (topParticipants.size() < 10) {
                topParticipants.add(MinigameParticipantResponse.of(player.nickname(), rank, player.score()));
            }
        }

        return new RankingSnapshot(rankedPlayers, List.copyOf(topParticipants), Instant.now());
    }

    private Instant rankingReferenceTime(CarrotRaidPlayer player) {
        return Optional.ofNullable(player.finishedAt()).orElse(player.lastUpdatedAt());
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
                    .filter(Optional::isPresent)
                    .map(Optional::get)
                    .forEach(userIds::add);
        }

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
            log.warn("Failed to parse participant key for carrot raid. key={}", key);
            return Optional.empty();
        }
    }

    private String resolveNickname(Long userId) {
        return guestRepository.findById(userId)
                .map(Guest::nickname)
                .filter(nickname -> !nickname.isBlank())
                .orElse("Player-" + userId);
    }

    private <T> T convertPayload(CarrotRaidSocketRequest request, Class<T> payloadType) {
        if (request.payload() == null) {
            throw new WebSocketException(CarrotRaidErrorType.INVALID_PAYLOAD);
        }

        try {
            return jsonConverter.convert(request.payload(), payloadType);
        } catch (IllegalArgumentException exception) {
            throw new WebSocketException(CarrotRaidErrorType.INVALID_PAYLOAD);
        }
    }

    private Instant parseInstant(String rawInstant) {
        if (rawInstant == null || rawInstant.isBlank()) {
            return null;
        }

        try {
            return Instant.parse(rawInstant);
        } catch (DateTimeParseException exception) {
            return null;
        }
    }

    private boolean isStale(Instant previousClientSentAt, Instant incomingClientSentAt) {
        return previousClientSentAt != null
                && incomingClientSentAt != null
                && incomingClientSentAt.isBefore(previousClientSentAt);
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
                CarrotRaidSocketMessage.of(
                        ERROR_TYPE,
                        new CarrotErrorPayload(errorType.getMessage(), errorType.getCode())
                )
        );
    }

    private record RankedPlayer(
            CarrotRaidPlayer player,
            int rank
    ) {
    }

    private record RankingSnapshot(
            List<RankedPlayer> rankedPlayers,
            List<MinigameParticipantResponse> topParticipants,
            Instant updatedAt
    ) {
    }

    private record PlayerScoreEntry(
            Long userId,
            int score,
            int rank
    ) {
    }
}
