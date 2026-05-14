package com.ssafy.be.domain.froghop.service;

import com.ssafy.be.domain.froghop.dto.request.FrogHopEndMinigamePayload;
import com.ssafy.be.domain.froghop.dto.request.FrogHopScoreUpdatePayload;
import com.ssafy.be.domain.froghop.dto.request.FrogHopSocketRequest;
import com.ssafy.be.domain.froghop.dto.response.FrogHopFinalRankingPayload;
import com.ssafy.be.domain.froghop.dto.response.FrogHopParticipantResponse;
import com.ssafy.be.domain.froghop.dto.response.FrogHopRankingUpdatePayload;
import com.ssafy.be.domain.froghop.dto.response.FrogHopStartPayload;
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
import com.ssafy.be.global.util.JsonConverter;
import com.ssafy.be.global.websocket.dto.RoomPublishTask;
import com.ssafy.be.global.websocket.exception.WebSocketException;
import com.ssafy.be.global.websocket.publisher.RoomPublisher;
import jakarta.annotation.PreDestroy;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.beans.factory.ObjectProvider;
import org.springframework.messaging.simp.SimpAttributesContextHolder;
import org.springframework.stereotype.Service;

import java.security.Principal;
import java.time.Instant;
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
import static com.ssafy.be.global.websocket.publisher.type.RoomEventType.FROG_HOP_FINAL_RANKING;
import static com.ssafy.be.global.websocket.publisher.type.RoomEventType.FROG_HOP_RANKING_UPDATE;
import static com.ssafy.be.global.websocket.publisher.type.RoomEventType.FROG_HOP_START;

@Slf4j
@RequiredArgsConstructor
@Service
public class FrogHopSocketService {
    private static final String FROG_HOP_SCORE_UPDATE = "FROG_HOP_SCORE_UPDATE";
    private static final String END_MINIGAME = "END_MINIGAME";

    // 라이브 랭킹 broadcast 주기 (PROTOCOL.md 권장)
    private static final long RANK_BROADCAST_INTERVAL_MS = 1500L;

    private final FrogHopMatchRepository frogHopMatchRepository;
    private final FrogHopPlayerRepository frogHopPlayerRepository;
    private final FrogHopSessionRegistry frogHopSessionRegistry;
    private final RoomRepository roomRepository;
    private final RoomParticipantRepository roomParticipantRepository;
    private final GuestRepository guestRepository;
    private final RedisOperator redisOperator;
    private final JsonConverter jsonConverter;
    private final RoomPublisher roomPublisher;
    private final RoomTotalScoreRepository roomTotalScoreRepository;
    private final ObjectProvider<FrogHopHandler> handlerProvider;

    private final ScheduledExecutorService broadcastExecutor = Executors.newScheduledThreadPool(1);
    private final ConcurrentHashMap<String, ScheduledFuture<?>> rankingTasks = new ConcurrentHashMap<>();
    private final ConcurrentHashMap<String, List<PlayerScoreEntry>> lastBroadcastSnapshots = new ConcurrentHashMap<>();

    public void handle(FrogHopSocketRequest request, String roomId, Principal principal) {
        handle(request, roomId, principal, resolveCurrentSessionId());
    }

    public void handle(FrogHopSocketRequest request, String roomId, Principal principal, String sessionId) {
        Long userId = null;
        String requestType = request != null ? request.type() : null;

        // 활성 사용자에게 에러 토스트가 보이지 않도록 모든 비정상 케이스를 silent drop으로 처리.
        // (이탈/디스커넥트 race, FE 구버전 이벤트, 검증 실패 등 → 서버 로그만 남기고 client에는 응답 X)
        try {
            if (requestType == null || requestType.isBlank()) {
                log.debug("FROG_HOP empty message type. roomId={}", roomId);
                return;
            }

            userId = extractUserId(principal);
            if (userId == null) {
                log.debug("FROG_HOP missing principal. roomId={}, type={}", roomId, requestType);
                return;
            }

            // 인증만 통과하면 처리 — Redis participant 엔트리 검사는 race-condition에 취약.
            // (10초 grace + leaveRoom cancel race 시 활성 유저의 participant 엔트리가 잠시 사라질 수 있음.
            //  그 때 메시지를 dropout하면 그 유저의 FrogHopPlayer 자체가 생성 안 되어 랭킹에서 누락됨.)
            // 보안: 인증된 유저(JWT 검증 완료)만 도달 가능. 무관한 방에 영향 줘봐야 게임 진행 무리 없음.

            frogHopSessionRegistry.bind(sessionId, roomId, userId);

            Room room = roomRepository.findById(roomId).orElse(null);
            if (room == null) {
                log.debug("FROG_HOP room not found. roomId={}", roomId);
                return;
            }
            // sender 본인의 player 엔트리는 항상 보장 (resolveRoomUserIds 누락 방어)
            ensurePlayerForSender(roomId, userId);
            ensurePlayersInitialized(roomId);

            switch (requestType) {
                case FROG_HOP_SCORE_UPDATE -> handleScoreUpdate(roomId, userId, request);
                case END_MINIGAME -> handleGameEnd(roomId, userId, request);
                default -> {
                    // 구버전 FROG_HOP_READY 등 미지원 타입은 silent drop.
                    log.debug("FROG_HOP unsupported message type. roomId={}, userId={}, type={}",
                            roomId, userId, requestType);
                }
            }
        } catch (Exception exception) {
            // 사용자에게 에러 메시지를 노출하지 않음. 서버 로그만.
            log.error("Unexpected frog hop socket error. roomId={}, userId={}, type={}",
                    roomId, userId, requestType, exception);
        }
    }

    /**
     * sender 본인의 FrogHopPlayer 엔트리 보장.
     * resolveRoomUserIds는 Redis participant 키 기반인데, race로 그 키가 잠시 사라지면
     * ensurePlayersInitialized가 sender의 엔트리를 만들지 못한다. 그럼 그 유저는 랭킹에서 빠진다.
     */
    private void ensurePlayerForSender(String roomId, Long userId) {
        frogHopPlayerRepository.findByRoomIdAndUserId(roomId, userId)
                .orElseGet(() -> createPlayer(roomId, userId, Instant.now()));
    }

    public void handleDisconnect(String sessionId) {
        FrogHopSessionRegistry.SessionBinding binding = frogHopSessionRegistry.remove(sessionId);
        if (binding == null || frogHopSessionRegistry.hasActiveSession(binding.roomId(), binding.userId())) {
            return;
        }

        frogHopPlayerRepository.findByRoomIdAndUserId(binding.roomId(), binding.userId())
                .ifPresent(player -> {
                    frogHopPlayerRepository.save(binding.roomId(), player.markDisconnected(Instant.now()));
                    // disconnect 이벤트는 즉시 broadcast — 떠난 유저 표시를 다른 클라에 빨리 반영.
                    // (CARROT/DASH 등 다른 게임 공통 컨벤션. SCORE_UPDATE만 batch로 처리.)
                    publishRankingUpdate(binding.roomId());
                    tryAutoComplete(binding.roomId());
                });
    }

    @PreDestroy
    public void shutdown() {
        broadcastExecutor.shutdownNow();
    }

    /**
     * 새 라운드 시작 직전 — 이전 라운드 잔재(stale match + player) 제거 후 fresh init.
     *
     * 이전 라운드의 finalizeMatch가 cleanupRedis 전에 예외로 종료되면 match key에
     * finalRankingPublished=true가 남아있어, 다음 라운드의 finalizeMatch가 즉시 false로
     * 빠져 FINAL_RANKING이 발송되지 않는 버그를 막는다. player carry-over도 방지.
     */
    public void initializePlayers(Room room) {
        cleanupRedis(room.roomId());
        ensurePlayersInitialized(room.roomId());
    }

    /**
     * Handler.start에서 호출 — Match 생성 후 즉시 FROG_HOP_START BROADCAST.
     * READY wait 패턴 폐기 (다른 게임과 통일). 새로고침/늦은 합류는 ROOM_RESYNC로 처리.
     *
     * computeIfAbsent 가드로 START broadcast + ranking 스케줄러 등록 모두 1회만 발화 (멱등).
     */
    public void startMatch(Room room, long scheduledStartAt) {
        String roomId = room.roomId();
        ensureMatch(roomId, scheduledStartAt);

        boolean[] firstCall = {false};
        rankingTasks.computeIfAbsent(roomId, ignored -> {
            firstCall[0] = true;
            return broadcastExecutor.scheduleAtFixedRate(
                    () -> {
                        try {
                            publishRankingUpdate(roomId);
                            tryAutoComplete(roomId);
                        } catch (Exception exception) {
                            log.error("Failed to publish frog hop ranking. roomId={}", roomId, exception);
                        }
                    },
                    RANK_BROADCAST_INTERVAL_MS,
                    RANK_BROADCAST_INTERVAL_MS,
                    TimeUnit.MILLISECONDS
            );
        });
        if (firstCall[0]) {
            frogHopMatchRepository.findByRoomId(roomId)
                    .ifPresent(match -> publishStart(roomId, match));
            // 첫 RANKING_UPDATE 즉시 발송 — FE가 inGameRanking을 placeholder 대신 BE 데이터로 빨리 전환.
            // (그렇지 않으면 첫 1.5s tick까지 FE는 props.liveRanking(이전 게임 누적)을 보여줘 stale.)
            // dedup snapshot이 비어있으므로 가드 통과해 정상 발송됨.
            publishRankingUpdate(roomId);
        }
    }

    public boolean finalizeMatch(Room room) {
        String roomId = room.roomId();
        FrogHopMatch match = frogHopMatchRepository.findByRoomId(roomId).orElse(null);
        if (match == null) {
            log.warn("FROG_HOP finalizeMatch: match not found. roomId={}", roomId);
            return false;
        }
        if (match.finalRankingPublished()) {
            log.warn("FROG_HOP finalizeMatch: already published. roomId={}", roomId);
            return false;
        }

        // 발송 전에 publish 플래그 먼저 set — race 시 중복 실행 방지.
        frogHopMatchRepository.save(match.publishFinalRanking(Instant.now()));

        try {
            List<FrogHopPlayer> players = frogHopPlayerRepository.findAllByRoomId(roomId);
            log.info("FROG_HOP finalizeMatch: players={}, roomId={}", players.size(), roomId);

            // 수신자 = player 엔트리 있는 유저 ∪ room 멤버 (이중 안전망).
            // race로 participant 엔트리가 사라진 활성 유저도 player 리스트에 있으면 FINAL_RANKING 수신.
            Set<Long> recipientSet = new LinkedHashSet<>();
            players.forEach(p -> recipientSet.add(p.userId()));
            try {
                recipientSet.addAll(resolveRoomUserIds(roomId));
            } catch (Exception e) {
                log.warn("FROG_HOP finalizeMatch: resolveRoomUserIds failed, using players only. roomId={}", roomId, e);
            }
            List<Long> recipientUserIds = List.copyOf(recipientSet);

            // 누적 점수 반영 (rank-based). 실패해도 FINAL_RANKING은 계속 발송.
            try {
                increaseTotalScore(room, players);
            } catch (Exception e) {
                log.error("FROG_HOP finalizeMatch: increaseTotalScore failed. roomId={}", roomId, e);
            }

            // 최종 랭킹 PRIVATE 발송 — 같은 rankings 배열을 모든 멤버에게.
            List<FrogHopParticipantResponse> rankings = buildRankings(players);
            FrogHopFinalRankingPayload payload = FrogHopFinalRankingPayload.builder()
                    .rankings(rankings)
                    .build();
            log.info("FROG_HOP finalizeMatch: sending FINAL_RANKING to {} users, rankings={}",
                    recipientUserIds.size(), rankings.size());

            for (Long userId : recipientUserIds) {
                try {
                    roomPublisher.publish(RoomPublishTask.of(PRIVATE, FROG_HOP_FINAL_RANKING, roomId, userId, payload));
                } catch (Exception e) {
                    log.error("FROG_HOP finalizeMatch: publish failed. roomId={}, userId={}", roomId, userId, e);
                }
            }

            // 마지막 랭킹 1회 강제 broadcast (정적 상태에서도 FE가 최신 받게)
            try {
                lastBroadcastSnapshots.remove(roomId);
                publishRankingUpdate(roomId);
            } catch (Exception e) {
                log.error("FROG_HOP finalizeMatch: final rank broadcast failed. roomId={}", roomId, e);
            }
        } finally {
            // 스케줄러 정리 + Redis 정리는 반드시 실행 — 다음 라운드에 stale state가 남지 않도록.
            ScheduledFuture<?> rankingTask = rankingTasks.remove(roomId);
            if (rankingTask != null) {
                rankingTask.cancel(false);
            }
            lastBroadcastSnapshots.remove(roomId);
            cleanupRedis(roomId);
        }

        return true;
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

    private void handleScoreUpdate(String roomId, Long userId, FrogHopSocketRequest request) {
        FrogHopScoreUpdatePayload payload = convertPayload(request, FrogHopScoreUpdatePayload.class);
        if (payload == null) return;
        Instant now = Instant.now();

        FrogHopPlayer current = frogHopPlayerRepository.findByRoomIdAndUserId(roomId, userId)
                .orElseGet(() -> createPlayer(roomId, userId, now));

        if (current.finished()) {
            return;
        }

        // FE의 state.highestRow는 사망 시 reset됨(monotonic 아님). row*10 == bestScore 강제 cap을
        // 적용하면 respawn 직후 validatedBest=0이 되어 의도와 어긋남.
        // → FE의 monotonic state.bestScore를 trust. BE는 updateLiveScore의 Math.max로 monotonic guard.
        int incomingRow = Math.max(0, payload.row());
        int incomingBest = Math.max(0, payload.bestScore());

        FrogHopPlayer updated = current.updateLiveScore(
                Math.max(0, payload.score()),
                incomingBest,
                incomingRow,
                now
        );
        frogHopPlayerRepository.save(roomId, updated);

        // 라이브 랭킹은 1.5초 scheduler가 batch로 발사 (부하 절감).
        // 100명 방 기준: 매 SCORE_UPDATE마다 발사하면 초당 100*100=10K 메시지 발생 가능
        // → 1.5초당 1회 100명에게 발사 = 약 67/s 로 압축.
        // 점수 변동 추적은 Redis 저장으로 충분 — 다음 tick에 반영됨 (최대 1.5초 지연).
    }

    private void handleGameEnd(String roomId, Long userId, FrogHopSocketRequest request) {
        FrogHopEndMinigamePayload payload = convertPayload(request, FrogHopEndMinigamePayload.class);
        if (payload == null) return;
        Instant now = Instant.now();

        FrogHopPlayer current = frogHopPlayerRepository.findByRoomIdAndUserId(roomId, userId)
                .orElseGet(() -> createPlayer(roomId, userId, now));

        FrogHopPlayer finished = current.finish(Math.max(0, payload.score()), now);
        frogHopPlayerRepository.save(roomId, finished);

        // 종료 이벤트는 즉시 broadcast — 한 명 끝났을 때 다른 유저 화면에 빨리 반영.
        // (CARROT/DASH 등 다른 게임 공통 컨벤션. SCORE_UPDATE만 batch로 처리.)
        publishRankingUpdate(roomId);
        tryAutoComplete(roomId);
    }

    /**
     * scheduledStartAt(GameService 단일 소스, epoch ms)을 사용해 Match 생성. 멱등.
     */
    private FrogHopMatch ensureMatch(String roomId, long scheduledStartAt) {
        return frogHopMatchRepository.findByRoomId(roomId)
                .orElseGet(() -> {
                    Instant now = Instant.now();
                    FrogHopMatch match = FrogHopMatch.create(
                            roomId,
                            now,
                            Instant.ofEpochMilli(scheduledStartAt),
                            ThreadLocalRandom.current().nextInt(1, Integer.MAX_VALUE)
                    );
                    frogHopMatchRepository.save(match);
                    return match;
                });
    }

    private void publishStart(String roomId, FrogHopMatch match) {
        FrogHopStartPayload payload = FrogHopStartPayload.from(match);
        roomPublisher.publish(RoomPublishTask.of(BROADCAST, FROG_HOP_START, roomId, null, payload));
    }

    /**
     * 재접속/늦은 합류 사용자에게 PRIVATE FROG_HOP_START 재발행 (원래 scheduledStartAt 그대로).
     * 활성 Match 없으면 false.
     */
    public boolean publishStartPrivateForResync(String roomId, Long userId) {
        FrogHopMatch match = frogHopMatchRepository.findByRoomId(roomId).orElse(null);
        if (match == null) {
            return false;
        }
        FrogHopStartPayload payload = FrogHopStartPayload.from(match);
        roomPublisher.publish(RoomPublishTask.of(PRIVATE, FROG_HOP_START, roomId, userId, payload));
        return true;
    }

    /**
     * 라이브 랭킹 — 100명 동접 대응 위해 BROADCAST 대신 PRIVATE per-user.
     *
     * 각 유저에게 보내는 페이로드:
     *  - 본인 ≤ 3위: top3 (3행)
     *  - 본인 ≥ 4위: top3 + 본인 row (4행)
     *
     * 사이즈 가이드: 1.5초 주기, top3~4행, ~400B → 100명×0.4KB/s = 40KB/s. STOMP/Redis 부담 없음.
     *
     * 직전 라운드와 전체 sorted 스냅샷이 동일하면 skip — 정적 상태 0 메시지.
     */
    private void publishRankingUpdate(String roomId) {
        List<FrogHopPlayer> players = frogHopPlayerRepository.findAllByRoomId(roomId);
        if (players.isEmpty()) {
            return;
        }
        List<FrogHopPlayer> sorted = sortForRanking(players);

        // 전체 sorted (userId, score, rank) 스냅샷으로 dedup — 4위 이하 변동도 감지.
        List<PlayerScoreEntry> currentSnapshot = new ArrayList<>(sorted.size());
        for (int i = 0; i < sorted.size(); i++) {
            FrogHopPlayer p = sorted.get(i);
            currentSnapshot.add(new PlayerScoreEntry(p.userId(), p.bestScore(), i + 1));
        }
        List<PlayerScoreEntry> previous = lastBroadcastSnapshots.get(roomId);
        if (previous != null && previous.equals(currentSnapshot)) {
            return;
        }
        lastBroadcastSnapshots.put(roomId, currentSnapshot);

        // top3 (공유)
        List<FrogHopParticipantResponse> top3 = new ArrayList<>(3);
        for (int i = 0; i < Math.min(3, sorted.size()); i++) {
            FrogHopPlayer p = sorted.get(i);
            top3.add(FrogHopParticipantResponse.of(p.nickname(), i + 1, p.bestScore()));
        }

        // 각 유저의 position 매핑
        java.util.Map<Long, Integer> positionByUserId = new java.util.HashMap<>(sorted.size() * 2);
        for (int i = 0; i < sorted.size(); i++) {
            positionByUserId.put(sorted.get(i).userId(), i + 1);
        }

        // 수신자 = player 엔트리 있는 유저 ∪ room 멤버 (이중 안전망).
        Set<Long> recipientSet = new LinkedHashSet<>();
        players.forEach(p -> recipientSet.add(p.userId()));
        try {
            recipientSet.addAll(resolveRoomUserIds(roomId));
        } catch (Exception e) {
            log.debug("FROG_HOP rankingUpdate: resolveRoomUserIds failed. roomId={}", roomId);
        }
        List<Long> recipients = List.copyOf(recipientSet);

        for (Long userId : recipients) {
            List<FrogHopParticipantResponse> userRankings = new ArrayList<>(4);
            userRankings.addAll(top3);

            Integer myPos = positionByUserId.get(userId);
            if (myPos != null && myPos > 3) {
                // 본인이 top3 밖 — 본인 row 추가
                FrogHopPlayer me = sorted.get(myPos - 1);
                userRankings.add(FrogHopParticipantResponse.of(me.nickname(), myPos, me.bestScore()));
            }

            FrogHopRankingUpdatePayload payload = FrogHopRankingUpdatePayload.builder()
                    .rankings(userRankings)
                    .build();
            try {
                roomPublisher.publish(RoomPublishTask.of(PRIVATE, FROG_HOP_RANKING_UPDATE, roomId, userId, payload));
            } catch (Exception e) {
                log.warn("FROG_HOP rankingUpdate publish failed. roomId={}, userId={}", roomId, userId, e);
            }
        }
    }

    /**
     * 최종 랭킹 응답 빌드 (top10). bestScore 내림차순, 동점은 finishedAt 빠름 → userId.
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
        // 동점 tiebreaker:
        //  1) finished 플레이어: finishedAt asc (먼저 끝낸 사람 우선) — finalize 후엔 불변이라 안정.
        //  2) 활성 플레이어: lastUpdatedAt을 쓰면 매 SCORE_UPDATE마다 갱신되어 동점자 간 rank가 flip,
        //     live ranking이 3행 ↔ 4행 진동하는 버그 → Instant.MAX로 통일하여 동점에선 userId로 결정.
        //  3) 최종 tiebreaker: userId asc (불변 → 결정적).
        return players.stream()
                .sorted(Comparator
                        .comparingInt(FrogHopPlayer::bestScore).reversed()
                        .thenComparing(
                                (FrogHopPlayer p) -> p.finished() && p.finishedAt() != null ? p.finishedAt() : Instant.MAX,
                                Comparator.nullsLast(Comparator.naturalOrder()))
                        .thenComparing(FrogHopPlayer::userId))
                .toList();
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
            log.warn("Failed to parse participant key for frog hop. key={}", key);
            return Optional.empty();
        }
    }

    private String resolveNickname(Long userId) {
        return guestRepository.findById(userId)
                .map(Guest::nickname)
                .filter(nickname -> !nickname.isBlank())
                .orElse("Player-" + userId);
    }

    /**
     * payload 변환 실패 시 null 반환 — 호출 측에서 null 체크 후 silent drop.
     * 에러 토스트를 사용자에게 띄우지 않기 위함.
     */
    private <T> T convertPayload(FrogHopSocketRequest request, Class<T> payloadType) {
        if (request.payload() == null) {
            return null;
        }

        try {
            return jsonConverter.convert(request.payload(), payloadType);
        } catch (IllegalArgumentException exception) {
            log.debug("FROG_HOP payload convert failed. type={}", payloadType.getSimpleName());
            return null;
        }
    }

    private String resolveCurrentSessionId() {
        try {
            return SimpAttributesContextHolder.currentAttributes().getSessionId();
        } catch (IllegalStateException exception) {
            return null;
        }
    }

    /**
     * Principal에서 userId 추출. 인증 실패 시 null — 호출 측에서 silent drop.
     * 다른 게임은 throw하지만 FROG_HOP은 에러 토스트 노출 방지를 위해 null 반환.
     */
    private Long extractUserId(Principal principal) {
        if (principal == null || principal.getName() == null || principal.getName().isBlank()) {
            return null;
        }
        try {
            return Long.parseLong(principal.getName());
        } catch (NumberFormatException exception) {
            return null;
        }
    }

    private record PlayerScoreEntry(
            Long userId,
            int score,
            int rank
    ) {
    }
}
