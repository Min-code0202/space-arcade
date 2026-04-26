package com.ssafy.be.domain.inthehexagon.service;

import com.ssafy.be.domain.auth.exception.AuthErrorType;
import com.ssafy.be.domain.game.entity.type.GameType;
import com.ssafy.be.domain.game.service.GameService;
import com.ssafy.be.domain.inthehexagon.dto.request.HexagonEndPayload;
import com.ssafy.be.domain.inthehexagon.dto.request.HexagonScoreUpdatePayload;
import com.ssafy.be.domain.inthehexagon.dto.request.HexagonSocketRequest;
import com.ssafy.be.domain.inthehexagon.dto.response.HexagonErrorPayload;
import com.ssafy.be.domain.inthehexagon.dto.response.HexagonFinalRankingPayload;
import com.ssafy.be.domain.inthehexagon.dto.response.HexagonParticipantResponse;
import com.ssafy.be.domain.inthehexagon.dto.response.HexagonRankingUpdatePayload;
import com.ssafy.be.domain.inthehexagon.dto.response.HexagonSocketMessage;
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
public class HexagonSocketService {
    private static final String IN_THE_HEXAGON_START = "IN_THE_HEXAGON_START";
    private static final String IN_THE_HEXAGON_RANKING_UPDATE = "IN_THE_HEXAGON_RANKING_UPDATE";
    private static final String RANK_MINIGAME = "RANK_MINIGAME";
    private static final String ERROR_TYPE = "IN_THE_HEXAGON_ERROR";
    private static final String PRIVATE_DESTINATION = "/queue/private";
    private static final String ERROR_DESTINATION = "/queue/errors";
    private static final long RANK_BROADCAST_INTERVAL_MS = 300L;
    private static final Duration MATCH_START_DELAY = Duration.ofSeconds(5);

    private final HexagonMatchRepository matchRepository;
    private final HexagonPlayerRepository playerRepository;
    private final RoomRepository roomRepository;
    private final RoomParticipantRepository roomParticipantRepository;
    private final GameService gameService;
    private final GuestRepository guestRepository;
    private final RedisOperator redisOperator;
    private final JsonConverter jsonConverter;
    private final SimpMessagingTemplate messagingTemplate;

    private final ScheduledExecutorService broadcastExecutor = Executors.newScheduledThreadPool(1);
    private final ConcurrentHashMap<String, ScheduledFuture<?>> rankingTasks = new ConcurrentHashMap<>();

    public void handle(HexagonSocketRequest request, String roomId, Principal principal) {
        Long userId = null;
        String requestType = request != null ? request.type() : null;

        try {
            if (requestType == null || requestType.isBlank()) {
                userId = extractUserId(principal);
                sendError(userId, HexagonErrorType.INVALID_MESSAGE_TYPE);
                return;
            }

            userId = extractUserId(principal);
            validateRoomContext(roomId, userId);
            ensurePlayersInitialized(roomId);

            switch (requestType) {
                case "IN_THE_HEXAGON_READY" -> handleReady(roomId, userId);
                case "IN_THE_HEXAGON_SCORE_UPDATE" -> handleScoreUpdate(roomId, userId, request);
                case "IN_THE_HEXAGON_END_MINIGAME" -> handleGameEnd(roomId, userId, request);
                default -> throw new WebSocketException(HexagonErrorType.INVALID_MESSAGE_TYPE);
            }
        } catch (WebSocketException e) {
            sendError(userId, e.getErrorType());
        } catch (Exception e) {
            log.error("Unexpected hexagon socket error. roomId={}, userId={}, type={}", roomId, userId, requestType, e);
            sendError(userId, GlobalErrorType.INTERNAL_SERVER_ERROR);
        }
    }

    @PreDestroy
    public void shutdown() {
        broadcastExecutor.shutdownNow();
    }

    private void handleReady(String roomId, Long userId) {
        HexagonMatch match = ensureMatch(roomId);
        ensureRankingTask(roomId);
        sendToUser(userId, HexagonSocketMessage.of(IN_THE_HEXAGON_START, HexagonStartPayload.from(match)));
    }

    private void handleScoreUpdate(String roomId, Long userId, HexagonSocketRequest request) {
        HexagonScoreUpdatePayload payload = convertPayload(request, HexagonScoreUpdatePayload.class);
        Instant now = Instant.now();
        Instant clientSentAt = parseInstant(payload.sentAt());

        HexagonPlayer current = playerRepository.findByRoomIdAndUserId(roomId, userId)
                .orElseGet(() -> createPlayer(roomId, userId, now));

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

    private void handleGameEnd(String roomId, Long userId, HexagonSocketRequest request) {
        HexagonEndPayload payload = convertPayload(request, HexagonEndPayload.class);
        Instant now = Instant.now();

        HexagonPlayer current = playerRepository.findByRoomIdAndUserId(roomId, userId)
                .orElseGet(() -> createPlayer(roomId, userId, now));

        playerRepository.save(roomId, current.finish(Math.max(0, payload.score()), now));

        publishRankingUpdate(roomId);
        publishFinalRankingIfComplete(roomId);
    }

    private HexagonMatch ensureMatch(String roomId) {
        return matchRepository.findByRoomId(roomId)
                .orElseGet(() -> {
                    HexagonMatch match = HexagonMatch.create(
                            roomId,
                            Instant.now(),
                            Instant.now().plus(MATCH_START_DELAY),
                            ThreadLocalRandom.current().nextInt(1, Integer.MAX_VALUE)
                    );
                    matchRepository.save(match);
                    return match;
                });
    }

    private void ensureRankingTask(String roomId) {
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

    private void ensurePlayersInitialized(String roomId) {
        Instant now = Instant.now();
        for (Long uid : resolveRoomUserIds(roomId)) {
            playerRepository.findByRoomIdAndUserId(roomId, uid)
                    .orElseGet(() -> createPlayer(roomId, uid, now));
        }
    }

    private HexagonPlayer createPlayer(String roomId, Long userId, Instant now) {
        HexagonPlayer player = HexagonPlayer.create(userId, resolveNickname(userId), now);
        playerRepository.save(roomId, player);
        return player;
    }

    private void publishRankingUpdate(String roomId) {
        RankingSnapshot snapshot = buildRankingSnapshot(roomId);
        if (snapshot.rankedPlayers().isEmpty()) return;

        for (RankedPlayer rp : snapshot.rankedPlayers()) {
            HexagonRankingUpdatePayload payload = HexagonRankingUpdatePayload.builder()
                    .rank(String.valueOf(rp.rank()))
                    .score(String.valueOf(rp.player().score()))
                    .participants(snapshot.topParticipants())
                    .updatedAt(snapshot.updatedAt().toString())
                    .build();
            sendToUser(rp.player().userId(), HexagonSocketMessage.of(IN_THE_HEXAGON_RANKING_UPDATE, payload));
        }
    }

    private void publishFinalRankingIfComplete(String roomId) {
        HexagonMatch match = matchRepository.findByRoomId(roomId).orElse(null);
        if (match == null || match.finalRankingPublished()) return;

        List<HexagonPlayer> players = playerRepository.findAllByRoomId(roomId);
        if (players.isEmpty()) return;

        List<Long> expectedUserIds = resolveRoomUserIds(roomId);
        boolean completed = expectedUserIds.stream()
                .map(uid -> players.stream().filter(p -> p.userId().equals(uid)).findFirst())
                .allMatch(opt -> opt.isPresent() && (opt.get().finished() || opt.get().disconnected()));

        if (!completed) return;

        matchRepository.save(match.publishFinalRanking(Instant.now()));

        RankingSnapshot snapshot = buildRankingSnapshot(roomId);
        for (RankedPlayer rp : snapshot.rankedPlayers()) {
            HexagonFinalRankingPayload payload = HexagonFinalRankingPayload.builder()
                    .rank(String.valueOf(rp.rank()))
                    .score(String.valueOf(rp.player().score()))
                    .participants(snapshot.topParticipants())
                    .build();
            sendToUser(rp.player().userId(), HexagonSocketMessage.of(RANK_MINIGAME, payload));
        }

        ScheduledFuture<?> task = rankingTasks.remove(roomId);
        if (task != null) task.cancel(false);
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
                .orElseThrow(() -> new WebSocketException(RoomErrorType.ROOM_NOT_FOUND));

        boolean isHost = room.hostId() != null && room.hostId().equals(userId);
        if (!isHost && !roomParticipantRepository.existsBy(roomId, userId)) {
            throw new WebSocketException(HexagonErrorType.PLAYER_NOT_IN_ROOM);
        }

        try {
            if (gameService.getCurrentGame(roomId) != GameType.IN_THE_HEXAGON) {
                throw new WebSocketException(HexagonErrorType.INVALID_GAME_CONTEXT);
            }
        } catch (BusinessException e) {
            throw new WebSocketException(e.getErrorType());
        }
    }

    private List<Long> resolveRoomUserIds(String roomId) {
        Room room = roomRepository.findById(roomId)
                .orElseThrow(() -> new WebSocketException(RoomErrorType.ROOM_NOT_FOUND));

        Set<Long> userIds = new LinkedHashSet<>();
        if (room.hostId() != null) userIds.add(room.hostId());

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
        if (idx < 0 || idx == key.length() - 1) return Optional.empty();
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

    private <T> T convertPayload(HexagonSocketRequest request, Class<T> type) {
        if (request.payload() == null) throw new WebSocketException(HexagonErrorType.INVALID_PAYLOAD);
        try {
            return jsonConverter.convert(request.payload(), type);
        } catch (IllegalArgumentException e) {
            throw new WebSocketException(HexagonErrorType.INVALID_PAYLOAD);
        }
    }

    private Instant parseInstant(String raw) {
        if (raw == null || raw.isBlank()) return null;
        try {
            return Instant.parse(raw);
        } catch (DateTimeParseException e) {
            return null;
        }
    }

    private boolean isStale(Instant prev, Instant incoming) {
        return prev != null && incoming != null && incoming.isBefore(prev);
    }

    private Long extractUserId(Principal principal) {
        if (principal == null || principal.getName() == null || principal.getName().isBlank()) {
            throw new WebSocketException(AuthErrorType.FAILED_AUTHENTICATION);
        }
        try {
            return Long.parseLong(principal.getName());
        } catch (NumberFormatException e) {
            throw new WebSocketException(AuthErrorType.FAILED_AUTHENTICATION);
        }
    }

    private void sendToUser(Long userId, HexagonSocketMessage message) {
        messagingTemplate.convertAndSendToUser(String.valueOf(userId), PRIVATE_DESTINATION, message);
    }

    private void sendError(Long userId, BaseErrorType errorType) {
        if (userId == null || errorType == null) return;
        messagingTemplate.convertAndSendToUser(
                String.valueOf(userId),
                ERROR_DESTINATION,
                HexagonSocketMessage.of(ERROR_TYPE, new HexagonErrorPayload(errorType.getMessage(), errorType.getCode()))
        );
    }

    private record RankedPlayer(HexagonPlayer player, int rank) {}
    private record RankingSnapshot(List<RankedPlayer> rankedPlayers, List<HexagonParticipantResponse> topParticipants, Instant updatedAt) {}
}
