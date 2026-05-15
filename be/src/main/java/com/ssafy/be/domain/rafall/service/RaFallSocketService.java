package com.ssafy.be.domain.rafall.service;

import com.ssafy.be.domain.rafall.dto.request.RaFallEndMinigamePayload;
import com.ssafy.be.domain.rafall.dto.request.RaFallJoinPayload;
import com.ssafy.be.domain.rafall.dto.request.RaFallScoreUpdatePayload;
import com.ssafy.be.domain.rafall.dto.request.RaFallSocketRequest;
import com.ssafy.be.domain.rafall.dto.response.RaFallErrorPayload;
import com.ssafy.be.domain.rafall.dto.response.RaFallParticipantResponse;
import com.ssafy.be.domain.rafall.dto.response.RaFallRankMinigamePayload;
import com.ssafy.be.domain.rafall.dto.response.RaFallRankingUpdatePayload;
import com.ssafy.be.domain.rafall.dto.response.RaFallSocketMessage;
import com.ssafy.be.domain.rafall.dto.response.RaFallStartPayload;
import com.ssafy.be.domain.rafall.model.RaFallMatch;
import com.ssafy.be.domain.rafall.model.RaFallPlayer;
import com.ssafy.be.domain.rafall.repository.RaFallMatchRepository;
import com.ssafy.be.domain.rafall.repository.RaFallPlayerRepository;
import com.ssafy.be.domain.rafall.util.RaFallRedisKeys;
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
import org.springframework.messaging.simp.SimpAttributesContextHolder;
import org.springframework.messaging.simp.SimpMessagingTemplate;
import org.springframework.stereotype.Service;

import static com.ssafy.be.global.websocket.publisher.type.DestType.BROADCAST;
import static com.ssafy.be.global.websocket.publisher.type.DestType.PRIVATE;
import static com.ssafy.be.global.websocket.publisher.type.RoomEventType.RA_FALL_FINAL_RANKING;
import static com.ssafy.be.global.websocket.publisher.type.RoomEventType.RA_FALL_RANKING_UPDATE;
import static com.ssafy.be.global.websocket.publisher.type.RoomEventType.RA_FALL_START;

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
import java.util.concurrent.ThreadLocalRandom;
import java.util.concurrent.TimeUnit;

@Slf4j
@RequiredArgsConstructor
@Service
public class RaFallSocketService {
    private static final String JOIN = "RA_FALL_JOIN";
    private static final String SCORE_UPDATE = "RA_FALL_SCORE_UPDATE";
    private static final String END_MINIGAME = "END_MINIGAME";
    private static final String ERROR_TYPE = "RA_FALL_ERROR";
    private static final String ERROR_DESTINATION = "/queue/errors";
    // 1500ms 주기 — 모든 미니게임 통일 (100명 매치 부하 통일 정책).
    private static final long RANK_BROADCAST_INTERVAL_MS = 1500L;

    private final JsonConverter jsonConverter;
    private final RaFallMatchRepository plagueApothecaryMatchRepository;
    private final RaFallPlayerRepository plagueApothecaryPlayerRepository;
    private final RaFallSessionRegistry sessionRegistry;
    private final RoomRepository roomRepository;
    private final RoomParticipantRepository roomParticipantRepository;
    private final GuestRepository guestRepository;
    private final RedisOperator redisOperator;
    private final SimpMessagingTemplate messagingTemplate;
    private final RoomPublisher roomPublisher;
    private final RoomTotalScoreRepository roomTotalScoreRepository;
    private final ObjectProvider<RaFallHandler> handlerProvider;

    private final ConcurrentHashMap<String, ScheduledFuture<?>> rankingTasks = new ConcurrentHashMap<>();
    private final ConcurrentHashMap<String, List<RaFallParticipantResponse>> lastBroadcastSnapshots = new ConcurrentHashMap<>();
    private final ScheduledExecutorService rankingExecutor = Executors.newScheduledThreadPool(1);

    public void handle(RaFallSocketRequest request, String roomId, Principal principal) {
        handle(request, roomId, principal, resolveCurrentSessionId());
    }

    public void handle(RaFallSocketRequest request, String roomId, Principal principal, String sessionId) {
        if (request == null || request.type() == null || request.type().isBlank()) {
            Long userId = extractUserId(principal);
            sendError(userId, "Invalid socket message type.", "RA_FALL_400");
            return;
        }

        Long userId = extractUserId(principal);
        if (!validateRoomContext(roomId, userId)) {
            return;
        }
        sessionRegistry.bind(sessionId, roomId, userId);

        // match 생성/스케줄러 시작은 handler.init/start에서만 — 단일 소스(scheduledStartAt) 보장.

        switch (request.type()) {
            case JOIN -> handleJoin(roomId, userId, request);
            case SCORE_UPDATE -> handleScoreUpdate(roomId, userId, request);
            case END_MINIGAME -> handleGameEnd(roomId, userId, request);
            default -> sendError(userId, "Unsupported plague apothecary message type.", "RA_FALL_404");
        }
    }

    public void handleDisconnect(String sessionId) {
        RaFallSessionRegistry.SessionBinding binding = sessionRegistry.remove(sessionId);
        if (binding == null || sessionRegistry.hasActiveSession(binding.roomId(), binding.userId())) {
            return;
        }

        plagueApothecaryPlayerRepository.findByRoomIdAndUserId(binding.roomId(), binding.userId())
                .ifPresent(player -> {
                    plagueApothecaryPlayerRepository.save(binding.roomId(), player.disconnect(Instant.now()));
                    publishRankingUpdate(binding.roomId());
                    tryAutoComplete(binding.roomId());
                });
    }

    @PreDestroy
    public void shutdown() {
        rankingExecutor.shutdownNow();
    }

    private void handleJoin(String roomId, Long userId, RaFallSocketRequest request) {
        if (request.payload() != null) {
            convertPayload(request, RaFallJoinPayload.class, userId);
        }
        plagueApothecaryPlayerRepository.findByRoomIdAndUserId(roomId, userId)
                .orElseGet(() -> createPlayer(roomId, userId, Instant.now()));
        publishRankingUpdate(roomId);
    }

    private void handleScoreUpdate(String roomId, Long userId, RaFallSocketRequest request) {
        RaFallScoreUpdatePayload payload = convertPayload(request, RaFallScoreUpdatePayload.class, userId);
        if (payload == null) {
            return;
        }

        Instant now = Instant.now();
        RaFallPlayer current = plagueApothecaryPlayerRepository.findByRoomIdAndUserId(roomId, userId)
                .orElseGet(() -> createPlayer(roomId, userId, now));

        if (current.finished()) {
            return;
        }

        plagueApothecaryPlayerRepository.save(roomId, current.updateScore(Math.max(0, payload.score()), now));
    }

    private void handleGameEnd(String roomId, Long userId, RaFallSocketRequest request) {
        RaFallEndMinigamePayload payload = convertPayload(request, RaFallEndMinigamePayload.class, userId);
        if (payload == null) {
            return;
        }

        Instant now = Instant.now();
        RaFallPlayer current = plagueApothecaryPlayerRepository.findByRoomIdAndUserId(roomId, userId)
                .orElseGet(() -> createPlayer(roomId, userId, now));

        if (!current.finished()) {
            plagueApothecaryPlayerRepository.save(roomId, current.finish(Math.max(0, payload.score()), now));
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
     * seed는 매치 첫 생성 시 1회 결정 → 이후 모든 플레이어가 같은 시퀀스/그리드 받음.
     */
    private RaFallMatch ensureMatch(String roomId, long scheduledStartAt) {
        return plagueApothecaryMatchRepository.findByRoomId(roomId)
                .orElseGet(() -> {
                    Instant now = Instant.now();
                    long seed = ThreadLocalRandom.current().nextLong(1L, 1_000_000_000L);
                    RaFallMatch match = RaFallMatch.create(
                            roomId, now, Instant.ofEpochMilli(scheduledStartAt), seed
                    );
                    plagueApothecaryMatchRepository.save(match);
                    return match;
                });
    }

    private void publishStart(String roomId) {
        plagueApothecaryMatchRepository.findByRoomId(roomId)
                .ifPresent(match -> {
                    RaFallStartPayload payload = RaFallStartPayload.from(match);
                    roomPublisher.publish(RoomPublishTask.of(BROADCAST, RA_FALL_START, roomId, null, payload));
                });
    }

    /**
     * 재접속한 사용자에게 PRIVATE RA_FALL_START 재발행. 활성 Match 없으면 false.
     * 새로고침/네트워크 끊김 후 재연결 시 FE가 START를 못 받아 WaitingForOthers에서 멈추는
     * 문제 해결 — PLAGUE/HEXAGON/DASH 등 다른 게임과 동일한 resync 패턴.
     */
    public boolean publishStartPrivateForResync(String roomId, Long userId) {
        return plagueApothecaryMatchRepository.findByRoomId(roomId)
                .map(match -> {
                    RaFallStartPayload payload = RaFallStartPayload.from(match);
                    roomPublisher.publish(RoomPublishTask.of(
                            com.ssafy.be.global.websocket.publisher.type.DestType.PRIVATE,
                            RA_FALL_START, roomId, userId, payload));
                    return true;
                })
                .orElse(false);
    }

    public void startMatch(Room room, long scheduledStartAt) {
        String roomId = room.roomId();
        ensureMatch(roomId, scheduledStartAt);
        boolean[] firstCall = {false};
        rankingTasks.computeIfAbsent(roomId, ignored -> {
            firstCall[0] = true;
            return rankingExecutor.scheduleAtFixedRate(
                    () -> {
                        try {
                            publishRankingUpdate(roomId);
                            tryAutoComplete(roomId);
                        } catch (Exception exception) {
                            log.error("Failed to publish plague apothecary ranking. roomId={}", roomId, exception);
                        }
                    },
                    RANK_BROADCAST_INTERVAL_MS,
                    RANK_BROADCAST_INTERVAL_MS,
                    TimeUnit.MILLISECONDS
            );
        });
        if (firstCall[0]) {
            publishStart(roomId);
        }
        publishRankingUpdate(roomId);
    }

    public boolean finalizeMatch(Room room) {
        String roomId = room.roomId();
        RaFallMatch match = plagueApothecaryMatchRepository.findByRoomId(roomId).orElse(null);
        if (match == null || match.finalRankingPublished()) {
            return false;
        }

        plagueApothecaryMatchRepository.save(match.publishFinalRanking(Instant.now()));

        List<RaFallPlayer> players = plagueApothecaryPlayerRepository.findAllByRoomId(roomId);

        increaseTotalScore(room, players);

        RankingSnapshot snapshot = buildRankingSnapshot(players);
        // 단일 BROADCAST — Redis pub/sub로 모든 서버에 1회 전파.
        // 본인 rank/score는 FE가 participants에서 nickname 매칭으로 추출.
        RaFallRankMinigamePayload payload = RaFallRankMinigamePayload.builder()
                .rank(0)
                .score(0)
                .participants(snapshot.participants())
                .build();
        roomPublisher.publish(RoomPublishTask.of(BROADCAST, RA_FALL_FINAL_RANKING, roomId, null, payload));

        // skip-equals 가드 우회용 마지막 강제 broadcast.
        lastBroadcastSnapshots.remove(roomId);
        publishRankingUpdate(roomId);

        ScheduledFuture<?> rankingTask = rankingTasks.remove(roomId);
        if (rankingTask != null) {
            rankingTask.cancel(false);
        }
        lastBroadcastSnapshots.remove(roomId);

        cleanupRedis(roomId);

        return true;
    }

    private void tryAutoComplete(String roomId) {
        RaFallMatch match = plagueApothecaryMatchRepository.findByRoomId(roomId).orElse(null);
        if (match == null || match.finalRankingPublished()) {
            return;
        }

        List<RaFallPlayer> players = plagueApothecaryPlayerRepository.findAllByRoomId(roomId);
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

        handlerProvider.getObject().end(room);
    }

    /**
     * 누적 점수 반영: 1224 ranking + N - rank + 1 변환은 RankBasedScoreCalculator가 담당.
     */
    private void increaseTotalScore(Room room, List<RaFallPlayer> players) {
        String roomId = room.roomId();
        List<RaFallPlayer> sorted = players.stream()
                .sorted(Comparator.comparingInt(RaFallPlayer::score).reversed())
                .toList();

        int n = roomParticipantRepository.findAll(roomId).size();
        RankBasedScoreCalculator.compute(sorted, RaFallPlayer::score, n)
                .forEach(r -> roomTotalScoreRepository.save(roomId, r.entry().userId(), r.rankBasedScore()));
    }

    private void cleanupRedis(String roomId) {
        redisOperator.delete(RaFallRedisKeys.getMatchKey(roomId));
        Set<String> keys = redisOperator.getKeys(RaFallRedisKeys.getPlayerKeyPattern(roomId));
        if (keys != null) {
            keys.forEach(redisOperator::delete);
        }
    }

    private void publishRankingUpdate(String roomId) {
        RankingSnapshot snapshot = buildRankingSnapshot(roomId);
        if (snapshot.participants().isEmpty()) {
            return;
        }

        List<RaFallParticipantResponse> previous = lastBroadcastSnapshots.get(roomId);
        if (previous != null && previous.equals(snapshot.participants())) {
            return;
        }
        lastBroadcastSnapshots.put(roomId, snapshot.participants());

        RaFallRankingUpdatePayload payload = RaFallRankingUpdatePayload.builder()
                .participants(snapshot.participants())
                .updatedAt(snapshot.updatedAt())
                .build();
        roomPublisher.publish(RoomPublishTask.of(BROADCAST, RA_FALL_RANKING_UPDATE, roomId, null, payload));
    }

    private RankingSnapshot buildRankingSnapshot(String roomId) {
        return buildRankingSnapshot(plagueApothecaryPlayerRepository.findAllByRoomId(roomId));
    }

    private RankingSnapshot buildRankingSnapshot(List<RaFallPlayer> players) {
        List<RaFallPlayer> sortedPlayers = players.stream()
                .sorted(Comparator
                        .comparingInt(RaFallPlayer::score).reversed()
                        .thenComparing(RaFallPlayer::nickname))
                .toList();

        List<RankedPlayer> rankedPlayers = new ArrayList<>(sortedPlayers.size());
        List<RaFallParticipantResponse> participants = new ArrayList<>(sortedPlayers.size());
        RaFallPlayer previous = null;
        int currentRank = 0;

        for (int index = 0; index < sortedPlayers.size(); index++) {
            RaFallPlayer player = sortedPlayers.get(index);
            if (previous == null || previous.score() != player.score()) {
                currentRank = index + 1;
            }
            rankedPlayers.add(new RankedPlayer(player, currentRank));
            participants.add(RaFallParticipantResponse.builder()
                    .nickname(player.nickname())
                    .score(player.score())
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

    private <T> T convertPayload(RaFallSocketRequest request, Class<T> payloadType, Long userId) {
        if (request.payload() == null) {
            sendError(userId, "Payload is required.", "RA_FALL_406");
            return null;
        }

        try {
            return jsonConverter.convert(request.payload(), payloadType);
        } catch (IllegalArgumentException exception) {
            sendError(userId, "Payload format is invalid.", "RA_FALL_407");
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
            sendError(userId, "Player is not in room.", "RA_FALL_408");
            return false;
        }
        return true;
    }

    private void ensurePlayersInitialized(String roomId) {
        Instant now = Instant.now();
        for (Long participantUserId : resolveRoomUserIds(roomId)) {
            plagueApothecaryPlayerRepository.findByRoomIdAndUserId(roomId, participantUserId)
                    .orElseGet(() -> createPlayer(roomId, participantUserId, now));
        }
    }

    private RaFallPlayer createPlayer(String roomId, Long userId, Instant now) {
        RaFallPlayer player = RaFallPlayer.create(userId, resolveNickname(userId), now);
        plagueApothecaryPlayerRepository.save(roomId, player);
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
            log.warn("Failed to parse plague apothecary participant key. key={}", key);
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
                RaFallSocketMessage.of(ERROR_TYPE, new RaFallErrorPayload(message, code))
        );
    }

    private record RankedPlayer(
            RaFallPlayer player,
            int rank
    ) {
    }

    private record RankingSnapshot(
            List<RankedPlayer> rankedPlayers,
            List<RaFallParticipantResponse> participants,
            String updatedAt
    ) {
    }
}
