package com.ssafy.be.domain.blossomslash.service;

import com.ssafy.be.domain.blossomslash.dto.request.BlossomJoinPayload;
import com.ssafy.be.domain.blossomslash.dto.request.BlossomScoreUpdatePayload;
import com.ssafy.be.domain.blossomslash.dto.request.BlossomSlashSocketRequest;
import com.ssafy.be.domain.blossomslash.dto.request.EndMinigamePayload;
import com.ssafy.be.domain.blossomslash.dto.response.BlossomErrorPayload;
import com.ssafy.be.domain.blossomslash.dto.response.BlossomParticipantResponse;
import com.ssafy.be.domain.blossomslash.dto.response.BlossomRankingUpdatePayload;
import com.ssafy.be.domain.blossomslash.dto.response.BlossomSlashSocketMessage;
import com.ssafy.be.domain.blossomslash.dto.response.RankMinigamePayload;
import com.ssafy.be.domain.blossomslash.model.BlossomSlashPlayer;
import com.ssafy.be.domain.blossomslash.model.BlossomSlashRoomState;
import com.ssafy.be.global.util.JsonConverter;
import jakarta.annotation.PreDestroy;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.messaging.simp.SimpMessageHeaderAccessor;
import org.springframework.messaging.simp.SimpMessageSendingOperations;
import org.springframework.messaging.simp.SimpMessageType;
import org.springframework.stereotype.Service;

import java.time.Instant;
import java.time.ZoneId;
import java.time.ZonedDateTime;
import java.time.format.DateTimeFormatter;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.List;
import java.util.Map;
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
    private static final String BLOSSOM_RANKING_UPDATE = "BLOSSOM_RANKING_UPDATE";
    private static final String END_MINIGAME = "END_MINIGAME";
    private static final String RANK_MINIGAME = "RANK_MINIGAME";
    private static final String ERROR_TYPE = "BLOSSOM_ERROR";
    private static final String PRIVATE_DESTINATION = "/queue/private";
    private static final String ERROR_DESTINATION = "/queue/errors";
    private static final long RANK_BROADCAST_INTERVAL_MS = 1000L;

    private final JsonConverter jsonConverter;
    private final BlossomSlashSessionRegistry sessionRegistry;
    private final SimpMessageSendingOperations messagingTemplate;

    private final Map<String, BlossomSlashRoomState> roomStates = new ConcurrentHashMap<>();
    private final Map<String, ScheduledFuture<?>> rankingTasks = new ConcurrentHashMap<>();
    private final ScheduledExecutorService rankingExecutor = Executors.newScheduledThreadPool(1);

    public void handle(BlossomSlashSocketRequest request, String roomId, String sessionId) {
        if (request == null || request.type() == null || request.type().isBlank()) {
            sendError(sessionId, "Invalid socket message type.", "BLOSSOM_400");
            return;
        }

        switch (request.type()) {
            case BLOSSOM_JOIN -> handleJoin(roomId, sessionId, request);
            case BLOSSOM_SCORE_UPDATE -> handleScoreUpdate(roomId, sessionId, request);
            case END_MINIGAME -> handleGameEnd(roomId, sessionId, request);
            default -> sendError(sessionId, "Unsupported blossom message type.", "BLOSSOM_404");
        }
    }

    public void handleDisconnect(String sessionId) {
        BlossomSlashSessionRegistry.SessionBinding binding = sessionRegistry.remove(sessionId);
        if (binding == null || sessionRegistry.hasActiveSession(binding.roomId(), binding.nickname())) {
            return;
        }

        BlossomSlashRoomState roomState = roomStates.get(binding.roomId());
        if (roomState == null) {
            return;
        }

        synchronized (roomState) {
            BlossomSlashPlayer player = roomState.getPlayer(binding.nickname());
            if (player == null || player.disconnected()) {
                return;
            }
            roomState.putPlayer(player.disconnect(Instant.now()));
        }

        publishRankingUpdate(binding.roomId());
        publishFinalRankingIfComplete(binding.roomId());
    }

    @PreDestroy
    public void shutdown() {
        rankingExecutor.shutdownNow();
    }

    private void handleJoin(String roomId, String sessionId, BlossomSlashSocketRequest request) {
        BlossomJoinPayload payload = convertPayload(request, BlossomJoinPayload.class, sessionId);
        if (payload == null || payload.nickname() == null || payload.nickname().isBlank()) {
            sendError(sessionId, "Nickname is required for BLOSSOM_JOIN.", "BLOSSOM_401");
            return;
        }

        BlossomSlashRoomState roomState = ensureRoomState(roomId);
        sessionRegistry.bind(sessionId, roomId, payload.nickname());
        ensureRankingTask(roomId);

        synchronized (roomState) {
            BlossomSlashPlayer player = roomState.getPlayer(payload.nickname());
            roomState.putPlayer(player == null
                    ? BlossomSlashPlayer.create(payload.nickname(), Instant.now())
                    : player.rejoin(Instant.now()));
        }

        publishRankingUpdate(roomId);
    }

    private void handleScoreUpdate(String roomId, String sessionId, BlossomSlashSocketRequest request) {
        BlossomSlashSessionRegistry.SessionBinding binding = validateBinding(roomId, sessionId);
        if (binding == null) {
            return;
        }

        BlossomScoreUpdatePayload payload = convertPayload(request, BlossomScoreUpdatePayload.class, sessionId);
        if (payload == null) {
            return;
        }

        BlossomSlashRoomState roomState = ensureRoomState(roomId);
        ensureRankingTask(roomId);

        synchronized (roomState) {
            BlossomSlashPlayer current = roomState.getPlayer(binding.nickname());
            if (current == null) {
                sendError(sessionId, "BLOSSOM_JOIN must be sent before score updates.", "BLOSSOM_402");
                return;
            }
            if (current.finished()) {
                return;
            }

            roomState.putPlayer(current.updateScore(
                    Math.max(0, payload.score()),
                    Math.max(0, payload.floor()),
                    Math.max(0L, payload.lastSuccessAt()),
                    Instant.now()
            ));
        }
    }

    private void handleGameEnd(String roomId, String sessionId, BlossomSlashSocketRequest request) {
        BlossomSlashSessionRegistry.SessionBinding binding = validateBinding(roomId, sessionId);
        if (binding == null) {
            return;
        }

        EndMinigamePayload payload = convertPayload(request, EndMinigamePayload.class, sessionId);
        if (payload == null) {
            return;
        }

        BlossomSlashRoomState roomState = ensureRoomState(roomId);
        synchronized (roomState) {
            BlossomSlashPlayer current = roomState.getPlayer(binding.nickname());
            if (current == null) {
                sendError(sessionId, "BLOSSOM_JOIN must be sent before END_MINIGAME.", "BLOSSOM_403");
                return;
            }
            if (!current.finished()) {
                roomState.putPlayer(current.finish(Math.max(0, payload.score()), Instant.now()));
            }
        }

        publishRankingUpdate(roomId);
        publishFinalRankingIfComplete(roomId);
    }

    private BlossomSlashSessionRegistry.SessionBinding validateBinding(String roomId, String sessionId) {
        BlossomSlashSessionRegistry.SessionBinding binding = sessionRegistry.find(sessionId);
        if (binding == null || !binding.roomId().equals(roomId)) {
            sendError(sessionId, "Session is not registered for this room.", "BLOSSOM_405");
            return null;
        }
        return binding;
    }

    private BlossomSlashRoomState ensureRoomState(String roomId) {
        BlossomSlashRoomState current = roomStates.get(roomId);
        if (current != null && !(current.finalRankingPublished() && !sessionRegistry.hasAnySession(roomId))) {
            return current;
        }

        BlossomSlashRoomState freshState = new BlossomSlashRoomState(roomId);
        roomStates.put(roomId, freshState);
        ScheduledFuture<?> previousTask = rankingTasks.remove(roomId);
        if (previousTask != null) {
            previousTask.cancel(false);
        }
        return freshState;
    }

    private void ensureRankingTask(String roomId) {
        rankingTasks.computeIfAbsent(roomId, ignored -> rankingExecutor.scheduleAtFixedRate(
                () -> {
                    try {
                        publishRankingUpdate(roomId);
                        publishFinalRankingIfComplete(roomId);
                    } catch (Exception exception) {
                        log.error("Failed to publish blossom slash ranking. roomId={}", roomId, exception);
                    }
                },
                RANK_BROADCAST_INTERVAL_MS,
                RANK_BROADCAST_INTERVAL_MS,
                TimeUnit.MILLISECONDS
        ));
    }

    private void publishRankingUpdate(String roomId) {
        BlossomSlashRoomState roomState = roomStates.get(roomId);
        if (roomState == null) {
            return;
        }

        RankingSnapshot snapshot = buildRankingSnapshot(roomState);
        if (snapshot.participants().isEmpty()) {
            return;
        }

        messagingTemplate.convertAndSend(
                "/topic/room/" + roomId,
                BlossomSlashSocketMessage.of(
                        BLOSSOM_RANKING_UPDATE,
                        BlossomRankingUpdatePayload.builder()
                                .participants(snapshot.participants())
                                .updatedAt(snapshot.updatedAt())
                                .build()
                )
        );
    }

    private void publishFinalRankingIfComplete(String roomId) {
        BlossomSlashRoomState roomState = roomStates.get(roomId);
        if (roomState == null) {
            return;
        }

        RankingSnapshot snapshot;
        synchronized (roomState) {
            if (roomState.finalRankingPublished()) {
                return;
            }

            List<BlossomSlashPlayer> players = roomState.players();
            if (players.isEmpty() || players.stream().anyMatch(player -> !player.finished() && !player.disconnected())) {
                return;
            }

            roomState.markFinalRankingPublished();
            snapshot = buildRankingSnapshot(players);
        }

        for (RankedPlayer rankedPlayer : snapshot.rankedPlayers()) {
            RankMinigamePayload payload = RankMinigamePayload.builder()
                    .rank(rankedPlayer.rank())
                    .score(rankedPlayer.player().score())
                    .participants(snapshot.participants())
                    .build();

            Set<String> sessionIds = sessionRegistry.findSessionIds(roomId, rankedPlayer.player().nickname());
            for (String sessionId : sessionIds) {
                sendToSession(sessionId, PRIVATE_DESTINATION, BlossomSlashSocketMessage.of(RANK_MINIGAME, payload));
            }
        }

        ScheduledFuture<?> rankingTask = rankingTasks.remove(roomId);
        if (rankingTask != null) {
            rankingTask.cancel(false);
        }
    }

    private RankingSnapshot buildRankingSnapshot(BlossomSlashRoomState roomState) {
        synchronized (roomState) {
            return buildRankingSnapshot(roomState.players());
        }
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
                ZonedDateTime.now(ZoneId.systemDefault()).format(DateTimeFormatter.ISO_OFFSET_DATE_TIME)
        );
    }

    private boolean sameRankingMetrics(BlossomSlashPlayer first, BlossomSlashPlayer second) {
        return first.score() == second.score()
                && first.floor() == second.floor()
                && first.lastSuccessAt() == second.lastSuccessAt();
    }

    private <T> T convertPayload(BlossomSlashSocketRequest request, Class<T> payloadType, String sessionId) {
        if (request.payload() == null) {
            sendError(sessionId, "Payload is required.", "BLOSSOM_406");
            return null;
        }

        try {
            return jsonConverter.convert(request.payload(), payloadType);
        } catch (IllegalArgumentException exception) {
            sendError(sessionId, "Payload format is invalid.", "BLOSSOM_407");
            return null;
        }
    }

    private void sendError(String sessionId, String message, String code) {
        if (sessionId == null || sessionId.isBlank()) {
            return;
        }
        sendToSession(
                sessionId,
                ERROR_DESTINATION,
                BlossomSlashSocketMessage.of(ERROR_TYPE, new BlossomErrorPayload(message, code))
        );
    }

    private void sendToSession(String sessionId, String destination, BlossomSlashSocketMessage message) {
        SimpMessageHeaderAccessor headerAccessor = SimpMessageHeaderAccessor.create(SimpMessageType.MESSAGE);
        headerAccessor.setSessionId(sessionId);
        headerAccessor.setLeaveMutable(true);

        messagingTemplate.convertAndSendToUser(
                sessionId,
                destination,
                message,
                headerAccessor.getMessageHeaders()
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
}
