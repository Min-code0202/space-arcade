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
import com.ssafy.be.domain.game.entity.type.GameType;
import com.ssafy.be.domain.room.exception.RoomErrorType;
import com.ssafy.be.domain.room.model.Room;
import com.ssafy.be.domain.room.repository.RoomParticipantRepository;
import com.ssafy.be.domain.room.repository.RoomRepository;
import com.ssafy.be.domain.game.service.GameService;
import com.ssafy.be.domain.room.service.RoomService;
import com.ssafy.be.domain.user.model.Guest;
import com.ssafy.be.domain.user.repository.GuestRepository;
import com.ssafy.be.global.exception.BusinessException;
import com.ssafy.be.global.infra.redis.RedisOperator;
import com.ssafy.be.global.response.error.BaseErrorType;
import com.ssafy.be.global.response.error.GlobalErrorType;
import com.ssafy.be.global.util.JsonConverter;
import com.ssafy.be.global.websocket.exception.WebSocketException;
import jakarta.annotation.PreDestroy;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.messaging.simp.SimpMessagingTemplate;
import org.springframework.messaging.simp.SimpAttributesContextHolder;
import org.springframework.stereotype.Service;

import java.security.Principal;
import java.time.Duration;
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

@Slf4j
@RequiredArgsConstructor
@Service
public class CarrotRaidSocketService {
    private static final String CARROT_READY = "CARROT_READY";
    private static final String CARROT_SCORE_UPDATE = "CARROT_SCORE_UPDATE";
    private static final String CARROT_START = "CARROT_START";
    private static final String CARROT_RANKING_UPDATE = "CARROT_RANKING_UPDATE";
    private static final String END_MINIGAME = "END_MINIGAME";
    private static final String RANK_MINIGAME = "RANK_MINIGAME";
    private static final String ERROR_TYPE = "CARROT_ERROR";
    private static final String PRIVATE_DESTINATION = "/queue/private";
    private static final String ERROR_DESTINATION = "/queue/errors";
    private static final long RANK_BROADCAST_INTERVAL_MS = 300L;
    private static final Duration MATCH_START_DELAY = Duration.ofSeconds(6);

    private final CarrotRaidMatchRepository carrotRaidMatchRepository;
    private final CarrotRaidPlayerRepository carrotRaidPlayerRepository;
    private final CarrotRaidSessionRegistry carrotRaidSessionRegistry;
    private final RoomRepository roomRepository;
    private final RoomParticipantRepository roomParticipantRepository;
    private final RoomService roomService;
    private final GameService gameService;
    private final GuestRepository guestRepository;
    private final RedisOperator redisOperator;
    private final JsonConverter jsonConverter;
    private final SimpMessagingTemplate messagingTemplate;

    private final ScheduledExecutorService broadcastExecutor = Executors.newScheduledThreadPool(1);
    private final ConcurrentHashMap<String, ScheduledFuture<?>> rankingTasks = new ConcurrentHashMap<>();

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

            ensurePlayersInitialized(roomId);
            ensureMatch(roomId);

            switch (requestType) {
                case CARROT_READY -> {
                }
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
                    publishFinalRankingIfComplete(binding.roomId());
                });
    }

    @PreDestroy
    public void shutdown() {
        broadcastExecutor.shutdownNow();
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

        publishRankingUpdate(roomId);
        publishFinalRankingIfComplete(roomId);
    }

    private void validateRoomContext(String roomId, Long userId) {
        Room room = roomRepository.findById(roomId)
                .orElseThrow(() -> new WebSocketException(RoomErrorType.ROOM_NOT_FOUND));

        boolean isHost = room.hostId() != null && room.hostId().equals(userId);
        if (!isHost && !roomParticipantRepository.existsBy(roomId, userId)) {
            throw new WebSocketException(CarrotRaidErrorType.PLAYER_NOT_IN_ROOM);
        }

        try {
            if (gameService.getCurrentGame(roomId) != GameType.CARROT_RAID) {
                throw new WebSocketException(CarrotRaidErrorType.INVALID_GAME_CONTEXT);
            }
        } catch (BusinessException exception) {
            throw new WebSocketException(exception.getErrorType());
        }
    }

    private CarrotRaidMatch ensureMatch(String roomId) {
        ensureRankingTask(roomId);

        return carrotRaidMatchRepository.findByRoomId(roomId)
                .orElseGet(() -> {
                    Instant now = Instant.now();
                    CarrotRaidMatch match = CarrotRaidMatch.create(
                            roomId,
                            now,
                            now.plus(MATCH_START_DELAY),
                            ThreadLocalRandom.current().nextInt(1, Integer.MAX_VALUE)
                    );
                    carrotRaidMatchRepository.save(match);
                    publishStart(roomId, match);
                    return match;
                });
    }

    private void ensureRankingTask(String roomId) {
        rankingTasks.computeIfAbsent(roomId, ignored -> broadcastExecutor.scheduleAtFixedRate(
                () -> {
                    try {
                        publishRankingUpdate(roomId);
                        publishFinalRankingIfComplete(roomId);
                    } catch (Exception exception) {
                        log.error("Failed to publish carrot raid ranking. roomId={}", roomId, exception);
                    }
                },
                RANK_BROADCAST_INTERVAL_MS,
                RANK_BROADCAST_INTERVAL_MS,
                TimeUnit.MILLISECONDS
        ));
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
        CarrotRaidSocketMessage message = CarrotRaidSocketMessage.of(CARROT_START, StartMinigamePayload.from(match));
        for (Long participantUserId : resolveRoomUserIds(roomId)) {
            sendToUser(participantUserId, message);
        }
    }

    private void publishRankingUpdate(String roomId) {
        RankingSnapshot snapshot = buildRankingSnapshot(roomId);
        if (snapshot.rankedPlayers().isEmpty()) {
            return;
        }

        for (RankedPlayer rankedPlayer : snapshot.rankedPlayers()) {
            MinigameRankingUpdatePayload payload = MinigameRankingUpdatePayload.builder()
                    .rank(String.valueOf(rankedPlayer.rank()))
                    .score(String.valueOf(rankedPlayer.player().score()))
                    .participants(snapshot.topParticipants())
                    .updatedAt(snapshot.updatedAt().toString())
                    .build();
            sendToUser(rankedPlayer.player().userId(), CarrotRaidSocketMessage.of(CARROT_RANKING_UPDATE, payload));
        }
    }

    private void publishFinalRankingIfComplete(String roomId) {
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

        CarrotRaidMatch publishedMatch = match.publishFinalRanking(Instant.now());
        carrotRaidMatchRepository.save(publishedMatch);

        RankingSnapshot snapshot = buildRankingSnapshot(roomId);
        for (RankedPlayer rankedPlayer : snapshot.rankedPlayers()) {
            MinigameRankingPayload payload = MinigameRankingPayload.builder()
                    .rank(String.valueOf(rankedPlayer.rank()))
                    .score(String.valueOf(rankedPlayer.player().score()))
                    .participants(snapshot.topParticipants())
                    .build();
            sendToUser(rankedPlayer.player().userId(), CarrotRaidSocketMessage.of(RANK_MINIGAME, payload));
        }

        ScheduledFuture<?> scheduledFuture = rankingTasks.remove(roomId);
        if (scheduledFuture != null) {
            scheduledFuture.cancel(false);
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

    private void sendToUser(Long userId, CarrotRaidSocketMessage message) {
        messagingTemplate.convertAndSendToUser(String.valueOf(userId), PRIVATE_DESTINATION, message);
    }

    private void sendError(Long userId, BaseErrorType errorType) {
        if (userId == null || errorType == null) {
            return;
        }

        sendToUser(
                userId,
                ERROR_DESTINATION,
                CarrotRaidSocketMessage.of(
                        ERROR_TYPE,
                        new CarrotErrorPayload(errorType.getMessage(), errorType.getCode())
                )
        );
    }

    private void sendToUser(Long userId, String destination, CarrotRaidSocketMessage message) {
        messagingTemplate.convertAndSendToUser(String.valueOf(userId), destination, message);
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
}
