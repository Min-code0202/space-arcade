package com.ssafy.be.domain.drilldown.service;

import com.ssafy.be.domain.drilldown.constant.DrillDownConstants;
import com.ssafy.be.domain.drilldown.dto.response.DrillDownEndResponse;
import com.ssafy.be.domain.drilldown.dto.response.DrillDownRankingUpdateResponse;
import com.ssafy.be.domain.drilldown.dto.response.DrillDownStartResponse;
import com.ssafy.be.domain.drilldown.dto.response.DrillDownUpdateResponse;
import com.ssafy.be.domain.drilldown.model.DrillDownMatch;
import com.ssafy.be.domain.drilldown.model.DrillDownPlayer;
import com.ssafy.be.domain.drilldown.repository.DrillDownMatchRepository;
import com.ssafy.be.domain.drilldown.repository.DrillDownPlayerRepository;
import com.ssafy.be.domain.drilldown.util.DrillDownRedisKeys;
import com.ssafy.be.domain.game.entity.type.GameType;
import com.ssafy.be.domain.game.event.GameEndedEvent;
import com.ssafy.be.domain.game.service.GameHandler;
import com.ssafy.be.domain.room.model.Room;
import com.ssafy.be.domain.room.repository.RoomParticipantRepository;
import com.ssafy.be.domain.room.repository.RoomRepository;
import com.ssafy.be.domain.room.repository.RoomTotalScoreRepository;
import com.ssafy.be.domain.room.scheduler.RoomScheduler;
import com.ssafy.be.domain.room.util.RankBasedScoreCalculator;
import com.ssafy.be.domain.user.model.Guest;
import com.ssafy.be.domain.user.repository.GuestRepository;
import com.ssafy.be.global.infra.redis.RedisOperator;
import com.ssafy.be.global.websocket.dto.RoomPublishTask;
import com.ssafy.be.global.websocket.publisher.RoomPublisher;
import jakarta.annotation.PreDestroy;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.context.ApplicationEventPublisher;
import org.springframework.messaging.simp.SimpAttributesContextHolder;
import org.springframework.stereotype.Service;

import java.time.Instant;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.HashMap;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Map;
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
import static com.ssafy.be.global.websocket.publisher.type.RoomEventType.DRILL_DOWN_END;
import static com.ssafy.be.global.websocket.publisher.type.RoomEventType.DRILL_DOWN_RANKING_UPDATE;
import static com.ssafy.be.global.websocket.publisher.type.RoomEventType.DRILL_DOWN_START;
import static com.ssafy.be.global.websocket.publisher.type.RoomEventType.DRILL_DOWN_UPDATE;

/**
 * DrillDown 라운드 라이프사이클 (GameHandler 구현).
 *
 * [멀티 인스턴스 대응 — Redis 기반]
 *   Match / Player 상태는 Redis. ip_hash sticky 환경에서도 모든 인스턴스가 공유.
 *
 * [실시간 랭킹]
 *   FrogHop과 동일한 패턴.
 *   - 1500ms 주기로 publishRankingUpdate (PRIVATE per-user, top3 + 본인 row, dedup)
 *   - 점수 변동(PROGRESS/FINISH/disconnect) 시 즉시 publishRankingUpdate 호출
 *   - ensurePlayerForSender: init 시점에 빠진 사용자도 첫 메시지로 자동 등록
 *
 * [멱등 종료]
 *   `finalized` 플래그 — RaFall/FrogHop 패턴 그대로. read-check-write race window 허용.
 *
 * [점수 정책]
 *   광물 보너스 점수 기능 제거 — score = finalDepth만.
 */
@Slf4j
@Service
@RequiredArgsConstructor
@SuppressWarnings("unchecked") // RoomPublishTask.of()가 raw type 반환 (framework)
public class DrillDownHandler implements GameHandler {

    /** 게임 종료 후 minigame-result 화면(자체 최종 랭킹) 노출 시간(초). */
    private static final int FINAL_RESULT_HOLD_SECONDS = 7;

    /** 라이브 랭킹 broadcast 주기. FrogHop과 동일. */
    private static final long RANK_BROADCAST_INTERVAL_MS = 1500L;

    private final DrillDownMatchRepository matchRepository;
    private final DrillDownPlayerRepository playerRepository;
    private final DrillDownSessionRegistry sessionRegistry;
    private final RoomScheduler roomScheduler;
    private final RoomPublisher roomPublisher;
    private final RoomRepository roomRepository;
    private final RoomTotalScoreRepository totalScoreRepository;
    private final RoomParticipantRepository roomParticipantRepository;
    private final GuestRepository guestRepository;
    private final RedisOperator redisOperator;
    private final ApplicationEventPublisher eventPublisher;

    private final ScheduledExecutorService broadcastExecutor = Executors.newScheduledThreadPool(1);
    private final ConcurrentHashMap<String, ScheduledFuture<?>> rankingTasks = new ConcurrentHashMap<>();
    private final ConcurrentHashMap<String, List<RankSnapshot>> lastBroadcastSnapshots = new ConcurrentHashMap<>();

    @Override
    public GameType getType() {
        return GameType.DRILL_DOWN;
    }

    @Override
    public void init(Room room) {
        // 이전 라운드 잔재 정리 후 참가자 사전 등록.
        cleanupRedis(room.roomId());
        Instant now = Instant.now();
        for (Long userId : resolveRoomUserIds(room.roomId())) {
            String nickname = lookupNickname(userId);
            playerRepository.save(room.roomId(), DrillDownPlayer.create(userId, nickname, now));
        }
    }

    @Override
    public void start(Room room, long scheduledStartAt) {
        DrillDownMatch match = ensureMatch(room, scheduledStartAt);

        DrillDownStartResponse payload = new DrillDownStartResponse(
                room.roomId(),
                Instant.now().toEpochMilli(),
                scheduledStartAt,
                match.seed(),
                DrillDownConstants.GAME_DURATION_SEC
        );
        roomPublisher.publish(RoomPublishTask.of(BROADCAST, DRILL_DOWN_START, room.roomId(), null, payload));

        // 라이브 랭킹 ticker — 어느 인스턴스든 켤 수 있지만 host 인스턴스 1대만 실제로 broadcast(멱등).
        startRankingTicker(room.roomId());

        // 강제 종료 스케줄: 잔여 시작 시간 + FE IntroOverlay(5s) + 플레이(60s).
        long remainingUntilStartMs = Math.max(0L, scheduledStartAt - System.currentTimeMillis());
        int forceEndDelaySec = (int) Math.ceil(remainingUntilStartMs / 1000.0)
                + DrillDownConstants.FE_INTRO_OVERLAY_SEC
                + DrillDownConstants.GAME_DURATION_SEC;
        roomScheduler.scheduleTask(room.roomId(), forceEndDelaySec, () -> end(room));

        log.info("DrillDown 시작 room={} seed={} expected={}",
                room.roomId(), match.seed(), match.expectedParticipantCount());
    }

    @Override
    public void end(Room room) {
        terminate(room.roomId());
    }

    @PreDestroy
    public void shutdown() {
        broadcastExecutor.shutdownNow();
    }

    // ============================================================
    //  GameEventHandler에서 호출하는 진입점
    // ============================================================

    public void onProgress(String roomId, Long userId, int currentDepth) {
        bindCurrentSession(roomId, userId);
        ensurePlayerForSender(roomId, userId);

        playerRepository.findByRoomIdAndUserId(roomId, userId).ifPresent(player -> {
            int clamped = clampDepth(currentDepth);
            playerRepository.save(roomId, player.updateProgress(clamped, Instant.now()));
            // 라이브 ranking은 1.5s scheduler에 위임 (모든 미니게임 통일 정책).
        });
    }

    public void onFinish(String roomId, Long userId, int finalDepth) {
        bindCurrentSession(roomId, userId);
        ensurePlayerForSender(roomId, userId);

        Optional<DrillDownPlayer> playerOpt = playerRepository.findByRoomIdAndUserId(roomId, userId);
        if (playerOpt.isEmpty()) {
            log.debug("FINISH 무시(player 없음) room={} user={}", roomId, userId);
            return;
        }
        DrillDownPlayer current = playerOpt.get();
        if (current.finished()) {
            log.debug("FINISH 무시(이미 종료) room={} user={}", roomId, userId);
            return;
        }

        int clamped = clampDepth(finalDepth);
        DrillDownPlayer finished = current.finish(clamped, Instant.now());
        playerRepository.save(roomId, finished);

        broadcastUpdate(roomId, userId, current.nickname(), clamped);
        // 라이브 ranking은 1.5s scheduler에 위임. terminate에서 마지막 broadcast 강제.
        tryAutoComplete(roomId);
    }

    @Override
    public boolean handleResync(String roomId, Long userId) {
        if (matchRepository.findByRoomId(roomId).isEmpty()) return false;
        handleReady(roomId, userId);
        return true;
    }

    public void handleReady(String roomId, Long userId) {
        bindCurrentSession(roomId, userId);
        ensurePlayerForSender(roomId, userId);
        matchRepository.findByRoomId(roomId).ifPresentOrElse(
                match -> {
                    DrillDownStartResponse payload = new DrillDownStartResponse(
                            roomId,
                            Instant.now().toEpochMilli(),
                            match.scheduledStartAt().toEpochMilli(),
                            match.seed(),
                            DrillDownConstants.GAME_DURATION_SEC
                    );
                    roomPublisher.publish(RoomPublishTask.of(
                            PRIVATE, DRILL_DOWN_START, roomId, userId, payload
                    ));
                    log.debug("DrillDown READY 처리: room={} user={}", roomId, userId);
                },
                () -> log.debug("DrillDown READY 무시(매치 없음, start 전): room={} user={}", roomId, userId)
        );
    }

    public void handleDisconnect(String sessionId) {
        DrillDownSessionRegistry.SessionBinding binding = sessionRegistry.remove(sessionId);
        if (binding == null) return;

        if (sessionRegistry.hasActiveSession(binding.roomId(), binding.userId())) {
            return;  // 멀티탭: 다른 active 세션 남아있음
        }

        String roomId = binding.roomId();
        Long userId = binding.userId();

        Optional<DrillDownPlayer> playerOpt = playerRepository.findByRoomIdAndUserId(roomId, userId);
        if (playerOpt.isEmpty()) return;
        DrillDownPlayer current = playerOpt.get();
        if (current.finished()) return;

        DrillDownPlayer disconnected = current.disconnect(Instant.now());
        playerRepository.save(roomId, disconnected);

        broadcastUpdate(roomId, userId, current.nickname(), 0);
        // 라이브 ranking은 1.5s scheduler에 위임. terminate에서 마지막 broadcast 강제.
        tryAutoComplete(roomId);
    }

    private void bindCurrentSession(String roomId, Long userId) {
        try {
            String sessionId = SimpAttributesContextHolder.currentAttributes().getSessionId();
            sessionRegistry.bind(sessionId, roomId, userId);
        } catch (IllegalStateException ignored) {
            // STOMP context 외부 호출 — 무시
        }
    }

    /**
     * sender 본인의 DrillDownPlayer 엔트리 보장.
     * init 시점에 빠졌거나(타이밍/race로 participant 키가 잠시 사라진 경우) 활성 메시지로 자동 등록.
     */
    private void ensurePlayerForSender(String roomId, Long userId) {
        if (matchRepository.findByRoomId(roomId).isEmpty()) return;  // start 전이면 등록하지 않음
        playerRepository.findByRoomIdAndUserId(roomId, userId)
                .orElseGet(() -> {
                    String nickname = lookupNickname(userId);
                    DrillDownPlayer player = DrillDownPlayer.create(userId, nickname, Instant.now());
                    playerRepository.save(roomId, player);
                    return player;
                });
    }

    // ============================================================
    //  내부
    // ============================================================

    private DrillDownMatch ensureMatch(Room room, long scheduledStartAt) {
        return matchRepository.findByRoomId(room.roomId())
                .orElseGet(() -> {
                    long seed = ThreadLocalRandom.current().nextLong();
                    int actualParticipantCount = roomParticipantRepository.findAll(room.roomId()).size();
                    DrillDownMatch match = DrillDownMatch.create(
                            room.roomId(),
                            Instant.now(),
                            Instant.ofEpochMilli(scheduledStartAt),
                            seed,
                            actualParticipantCount
                    );
                    matchRepository.save(match);
                    return match;
                });
    }

    /**
     * 모든 방 사용자가 finished/disconnected이면 terminate 진입.
     * FrogHop 패턴 — 시작 시점 expected가 아닌 현재 방 사용자 동적 조회 기반.
     */
    private void tryAutoComplete(String roomId) {
        DrillDownMatch match = matchRepository.findByRoomId(roomId).orElse(null);
        if (match == null || match.finalized()) return;

        List<DrillDownPlayer> players = playerRepository.findAllByRoomId(roomId);
        if (players.isEmpty()) return;

        List<Long> expectedUserIds = resolveRoomUserIds(roomId);
        boolean allDone = expectedUserIds.stream()
                .map(uid -> players.stream().filter(p -> p.userId().equals(uid)).findFirst())
                .allMatch(opt -> opt.isPresent() && (opt.get().finished() || opt.get().disconnected()));

        if (!allDone) return;

        terminate(roomId);
    }

    private void terminate(String roomId) {
        DrillDownMatch match = matchRepository.findByRoomId(roomId).orElse(null);
        if (match == null) {
            log.debug("terminate 무시(매치 없음) room={}", roomId);
            return;
        }
        if (match.finalized()) {
            log.debug("terminate 중복 호출(이미 종료됨) room={}", roomId);
            return;
        }

        // race window: 다른 인스턴스도 동시에 여기 도달 가능 — RaFall/FrogHop 패턴 그대로.
        matchRepository.save(match.markFinalized(Instant.now()));

        try {
            roomScheduler.cancelScheduledTask(roomId);

            List<DrillDownPlayer> players = playerRepository.findAllByRoomId(roomId);
            // score() = finished ? finalDepth : currentDepth.
            // FINISH 미도착(강제 종료 등) 플레이어도 마지막 PROGRESS 깊이로 평가 — 0 표시 방지.
            List<DrillDownPlayer> sorted = players.stream()
                    .sorted(Comparator.comparingInt(DrillDownPlayer::score).reversed())
                    .toList();

            int n = roomParticipantRepository.findAll(roomId).size();
            List<RankBasedScoreCalculator.Ranked<DrillDownPlayer>> ranked =
                    RankBasedScoreCalculator.compute(sorted, DrillDownPlayer::score, n);

            ranked.forEach(r ->
                    totalScoreRepository.save(roomId, r.entry().userId(), r.rankBasedScore())
            );

            List<DrillDownEndResponse.RankEntry> entries = ranked.stream()
                    .map(r -> new DrillDownEndResponse.RankEntry(
                            r.entry().userId(),
                            r.entry().nickname(),
                            r.entry().score(),
                            r.rank(),
                            r.entry().score()
                    ))
                    .toList();

            DrillDownEndResponse payload = new DrillDownEndResponse(entries, System.currentTimeMillis());
            roomPublisher.publish(RoomPublishTask.of(BROADCAST, DRILL_DOWN_END, roomId, null, payload));

            // 1.5초 dedup 가드 때문에 마지막 점수 변동이 RANKING_UPDATE로 안 나갈 수 있음.
            // dedup snapshot 비우고 마지막 1회 강제 broadcast.
            lastBroadcastSnapshots.remove(roomId);
            publishRankingUpdate(roomId);

            log.info("DrillDown 종료 room={} winner={}",
                    roomId,
                    entries.isEmpty() ? "없음"
                            : entries.get(0).nickname() + "(" + entries.get(0).score() + "점)");
        } finally {
            stopRankingTicker(roomId);
            cleanupRedis(roomId);
        }

        // minigame-result 카드 7초 후 누적 점수 화면으로 진행.
        roomScheduler.scheduleTask(
                roomId,
                FINAL_RESULT_HOLD_SECONDS,
                () -> eventPublisher.publishEvent(new GameEndedEvent(roomId))
        );
    }

    private void startRankingTicker(String roomId) {
        rankingTasks.computeIfAbsent(roomId, ignored -> broadcastExecutor.scheduleAtFixedRate(
                () -> {
                    try {
                        publishRankingUpdate(roomId);
                        tryAutoComplete(roomId);
                    } catch (Exception e) {
                        log.error("DrillDown ranking ticker failed. roomId={}", roomId, e);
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

    /**
     * 라이브 랭킹 — PRIVATE per-user (top3 + 본인 row).
     * 전체 sorted (userId, depth, rank) 스냅샷 dedup으로 정적 상태에선 0 메시지.
     * FrogHop의 publishRankingUpdate를 그대로 본떠 옴.
     */
    private void publishRankingUpdate(String roomId) {
        List<DrillDownPlayer> players = playerRepository.findAllByRoomId(roomId);
        if (players.isEmpty()) return;

        // 동점 tiebreaker:
        //  1) finished 플레이어: finishedAt asc (먼저 끝낸 사람 우선) — 불변이라 안정.
        //  2) 활성 플레이어: Instant.MAX 통일 → 동점에선 userId로 결정.
        //     (updatedAt을 쓰면 매 progress마다 갱신되어 동점자 rank가 flip → 라이브 ranking 진동 버그.)
        //  3) 최종 tiebreaker: userId asc (불변 → 결정적).
        List<DrillDownPlayer> sorted = players.stream()
                .sorted(Comparator.comparingInt(DrillDownPlayer::score).reversed()
                        .thenComparing(
                                (DrillDownPlayer p) -> p.finished() && p.finishedAt() != null ? p.finishedAt() : Instant.MAX,
                                Comparator.nullsLast(Comparator.naturalOrder()))
                        .thenComparing(DrillDownPlayer::userId))
                .toList();

        List<RankSnapshot> currentSnapshot = new ArrayList<>(sorted.size());
        for (int i = 0; i < sorted.size(); i++) {
            DrillDownPlayer p = sorted.get(i);
            currentSnapshot.add(new RankSnapshot(p.userId(), p.score(), i + 1));
        }
        List<RankSnapshot> previous = lastBroadcastSnapshots.get(roomId);
        if (previous != null && previous.equals(currentSnapshot)) return;
        lastBroadcastSnapshots.put(roomId, currentSnapshot);

        // top5 (공유 부분) — sorted 첫 5명.
        List<DrillDownRankingUpdateResponse.Entry> top5 = new ArrayList<>(5);
        for (int i = 0; i < Math.min(5, sorted.size()); i++) {
            DrillDownPlayer p = sorted.get(i);
            top5.add(DrillDownRankingUpdateResponse.Entry.of(p.nickname(), i + 1, p.score()));
        }

        Map<Long, Integer> positionByUserId = new HashMap<>(sorted.size() * 2);
        for (int i = 0; i < sorted.size(); i++) {
            positionByUserId.put(sorted.get(i).userId(), i + 1);
        }

        Set<Long> recipientSet = new LinkedHashSet<>();
        players.forEach(p -> recipientSet.add(p.userId()));
        try {
            recipientSet.addAll(resolveRoomUserIds(roomId));
        } catch (Exception ignored) {
            // resolveRoomUserIds 실패해도 player 기준 발송은 진행
        }

        for (Long userId : recipientSet) {
            List<DrillDownRankingUpdateResponse.Entry> userRankings = new ArrayList<>(6);
            userRankings.addAll(top5);

            // 본인이 top5 밖(6위 이상)이면 본인 row 추가.
            Integer myPos = positionByUserId.get(userId);
            if (myPos != null && myPos > 5) {
                DrillDownPlayer me = sorted.get(myPos - 1);
                userRankings.add(DrillDownRankingUpdateResponse.Entry.of(me.nickname(), myPos, me.score()));
            }

            DrillDownRankingUpdateResponse payload = DrillDownRankingUpdateResponse.builder()
                    .rankings(userRankings)
                    .build();
            try {
                roomPublisher.publish(RoomPublishTask.of(
                        PRIVATE, DRILL_DOWN_RANKING_UPDATE, roomId, userId, payload
                ));
            } catch (Exception e) {
                log.warn("DrillDown rankingUpdate publish failed. roomId={}, userId={}", roomId, userId, e);
            }
        }
    }

    private void broadcastUpdate(String roomId, Long userId, String nickname, int finalDepth) {
        List<DrillDownPlayer> players = playerRepository.findAllByRoomId(roomId);
        int finishedCount = (int) players.stream().filter(DrillDownPlayer::finished).count();
        int totalCount = matchRepository.findByRoomId(roomId)
                .map(DrillDownMatch::expectedParticipantCount)
                .orElse(players.size());

        DrillDownUpdateResponse payload = new DrillDownUpdateResponse(
                finishedCount,
                totalCount,
                userId,
                nickname,
                finalDepth
        );
        roomPublisher.publish(RoomPublishTask.of(
                BROADCAST, DRILL_DOWN_UPDATE, roomId, null, payload
        ));
    }

    private void cleanupRedis(String roomId) {
        redisOperator.delete(DrillDownRedisKeys.getMatchKey(roomId));
        Set<String> keys = redisOperator.getKeys(DrillDownRedisKeys.getPlayerKeyPattern(roomId));
        if (keys != null) {
            keys.forEach(redisOperator::delete);
        }
    }

    /**
     * 현재 방의 사용자 ID (host + participants). FrogHop과 동일 패턴.
     * tryAutoComplete가 라운드 종료 시점의 실제 방 멤버를 기준으로 판단하도록.
     */
    private List<Long> resolveRoomUserIds(String roomId) {
        Room room = roomRepository.findById(roomId).orElse(null);
        if (room == null) return List.of();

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

    private int clampDepth(int v) {
        if (v < 0) return 0;
        return Math.min(v, DrillDownConstants.MAX_REASONABLE_DEPTH);
    }

    private String lookupNickname(Long userId) {
        return guestRepository.findById(userId).map(Guest::nickname).orElse("?");
    }

    private record RankSnapshot(Long userId, int score, int rank) {
    }
}
