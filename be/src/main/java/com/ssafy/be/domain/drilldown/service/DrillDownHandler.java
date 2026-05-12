package com.ssafy.be.domain.drilldown.service;

import com.ssafy.be.domain.drilldown.constant.DrillDownConstants;
import com.ssafy.be.domain.drilldown.dto.response.DrillDownEndResponse;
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
import com.ssafy.be.domain.room.model.Participant;
import com.ssafy.be.domain.room.model.Room;
import com.ssafy.be.domain.room.repository.RoomParticipantRepository;
import com.ssafy.be.domain.room.repository.RoomTotalScoreRepository;
import com.ssafy.be.domain.room.scheduler.RoomScheduler;
import com.ssafy.be.domain.room.util.RankBasedScoreCalculator;
import com.ssafy.be.domain.user.model.Guest;
import com.ssafy.be.domain.user.repository.GuestRepository;
import com.ssafy.be.global.infra.redis.RedisOperator;
import com.ssafy.be.global.websocket.dto.RoomPublishTask;
import com.ssafy.be.global.websocket.publisher.RoomPublisher;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.context.ApplicationEventPublisher;
import org.springframework.messaging.simp.SimpAttributesContextHolder;
import org.springframework.stereotype.Service;

import java.time.Instant;
import java.util.Comparator;
import java.util.List;
import java.util.Optional;
import java.util.Set;
import java.util.concurrent.ThreadLocalRandom;

import static com.ssafy.be.global.websocket.publisher.type.DestType.BROADCAST;
import static com.ssafy.be.global.websocket.publisher.type.DestType.PRIVATE;
import static com.ssafy.be.global.websocket.publisher.type.RoomEventType.DRILL_DOWN_END;
import static com.ssafy.be.global.websocket.publisher.type.RoomEventType.DRILL_DOWN_START;
import static com.ssafy.be.global.websocket.publisher.type.RoomEventType.DRILL_DOWN_UPDATE;

/**
 * DrillDown 라운드 라이프사이클 (GameHandler 구현).
 *
 * [멀티 인스턴스 대응 — Redis 기반]
 *   Match / Player 상태를 Redis로 옮겨 ip_hash sticky 환경에서도 모든 인스턴스가 공유.
 *   기존 JVM 메모리 ConcurrentMap(`DrillDownSessionManager`)에서는 인스턴스마다 세션이 갈려
 *   FINISH 메시지가 drop 되는 문제가 있었음.
 *
 * 흐름:
 *   init  → 방 참가자 전원을 DrillDownPlayer로 Redis에 사전 등록
 *   start → ensureMatch (멱등) + DRILL_DOWN_START broadcast + GAME_DURATION_SEC 후 강제 종료 예약
 *   onProgress → Player 현재 깊이 갱신 (broadcast 없음)
 *   onFinish → Player.finish + DRILL_DOWN_UPDATE broadcast + tryAutoComplete
 *   tryAutoComplete → 전원(finished || disconnected) 시 end 진입
 *   end → terminate
 *   terminate → Match.finalized 체크 후 atomic-ish 종료. 점수 변환·저장 후 DRILL_DOWN_END broadcast.
 *               cleanupRedis 후 GameEndedEvent 지연 발행.
 *
 * [멱등 종료]
 *   `finalized` 플래그는 read-check-write라 race window가 있지만 RaFall 패턴 그대로 채택.
 *   정상 게임 흐름에서 동시 finalize 확률은 매우 낮음.
 */
@Slf4j
@Service
@RequiredArgsConstructor
@SuppressWarnings("unchecked") // RoomPublishTask.of()가 raw type 반환 (framework)
public class DrillDownHandler implements GameHandler {

    /** 게임 종료 후 minigame-result 화면(자체 최종 랭킹) 노출 시간(초). 다른 게임과 통일. */
    private static final int FINAL_RESULT_HOLD_SECONDS = 7;

    private final DrillDownMatchRepository matchRepository;
    private final DrillDownPlayerRepository playerRepository;
    private final DrillDownSessionRegistry sessionRegistry;
    private final RoomScheduler roomScheduler;
    private final RoomPublisher roomPublisher;
    private final RoomTotalScoreRepository totalScoreRepository;
    private final RoomParticipantRepository roomParticipantRepository;
    private final GuestRepository guestRepository;
    private final RedisOperator redisOperator;
    private final ApplicationEventPublisher eventPublisher;

    @Override
    public GameType getType() {
        return GameType.DRILL_DOWN;
    }

    @Override
    public void init(Room room) {
        // 이전 라운드 잔재 정리 후 참가자 사전 등록.
        cleanupRedis(room.roomId());
        Instant now = Instant.now();
        for (Participant participant : roomParticipantRepository.findAll(room.roomId())) {
            Long userId = participant.userId();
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

        // 강제 종료 스케줄: 잔여 시작 시간 + FE IntroOverlay(5s) + 플레이(60s).
        // roomScheduler는 인스턴스 로컬 — start()가 도는 호스트 인스턴스에서만 예약된다.
        // 다른 인스턴스의 onFinish가 먼저 tryAutoComplete로 terminate해도 finalized 플래그로 멱등 처리됨.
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

    // ============================================================
    //  GameEventHandler에서 호출하는 진입점
    // ============================================================

    /**
     * 진행 깊이 보고. Player.currentDepth만 갱신, broadcast 없음.
     * 사전 등록되지 않은 사용자는 무시(매치 외 발화 방어).
     */
    public void onProgress(String roomId, Long userId, int currentDepth) {
        bindCurrentSession(roomId, userId);
        playerRepository.findByRoomIdAndUserId(roomId, userId).ifPresent(player -> {
            int clamped = clampDepth(currentDepth);
            playerRepository.save(roomId, player.updateProgress(clamped, Instant.now()));
        });
    }

    /**
     * 최종 결과 보고. UPDATE broadcast + 전원 종료 시 즉시 end.
     */
    public void onFinish(String roomId, Long userId, int finalDepth, int mineralBonusDepth, int score) {
        bindCurrentSession(roomId, userId);

        Optional<DrillDownPlayer> playerOpt = playerRepository.findByRoomIdAndUserId(roomId, userId);
        if (playerOpt.isEmpty()) {
            log.debug("FINISH 무시(player 없음, 매치 외 발화) room={} user={}", roomId, userId);
            return;
        }
        DrillDownPlayer current = playerOpt.get();
        if (current.finished()) {
            log.debug("FINISH 무시(이미 종료) room={} user={}", roomId, userId);
            return;
        }

        int clampedFinal = clampDepth(finalDepth);
        int clampedBonus = clampDepth(mineralBonusDepth);
        int verifiedScore = clampedFinal + clampedBonus;
        if (score != verifiedScore) {
            log.warn("DrillDown score 불일치 room={} user={} reported={} expected={}",
                    roomId, userId, score, verifiedScore);
        }

        DrillDownPlayer finished = current.finish(clampedFinal, clampedBonus, verifiedScore, Instant.now());
        playerRepository.save(roomId, finished);

        broadcastUpdate(roomId, userId, current.nickname(), clampedFinal);

        tryAutoComplete(roomId);
    }

    @Override
    public boolean handleResync(String roomId, Long userId) {
        if (matchRepository.findByRoomId(roomId).isEmpty()) return false;
        handleReady(roomId, userId);
        return true;
    }

    /**
     * 클라가 DRILL_DOWN_READY 송신 시 호출.
     * 매치가 있으면 그 클라이언트에게 PRIVATE으로 START 재발행.
     */
    public void handleReady(String roomId, Long userId) {
        bindCurrentSession(roomId, userId);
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

    /**
     * WebSocket 세션 disconnect 처리.
     * 미종료 Player를 disconnect()(forfeit 0) 처리하여 isAllFinished 조건 트리거.
     */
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
        if (current.finished()) {
            log.debug("disconnect 무시(이미 종료) room={} user={}", roomId, userId);
            return;
        }

        DrillDownPlayer disconnected = current.disconnect(Instant.now());
        playerRepository.save(roomId, disconnected);

        broadcastUpdate(roomId, userId, current.nickname(), 0);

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

    // ============================================================
    //  내부
    // ============================================================

    /**
     * 매치 생성을 멱등하게 보장.
     * 동시 호출 시 미세한 race가 있지만 start()는 host 인스턴스에서만 호출되므로 사실상 단일 호출.
     */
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
     * 모든 Player가 finished/disconnected이면 terminate 진입.
     * 어느 인스턴스에서든 호출 가능 — terminate는 finalized 플래그로 멱등.
     */
    private void tryAutoComplete(String roomId) {
        DrillDownMatch match = matchRepository.findByRoomId(roomId).orElse(null);
        if (match == null || match.finalized()) return;

        List<DrillDownPlayer> players = playerRepository.findAllByRoomId(roomId);
        if (players.isEmpty()) return;
        if (players.size() < match.expectedParticipantCount()) return;

        boolean allDone = players.stream().allMatch(p -> p.finished() || p.disconnected());
        if (!allDone) return;

        terminate(roomId);
    }

    /**
     * 라운드 종료 처리. 정상 전원 종료와 60초 timeout 두 경로에서 호출되므로 멱등.
     * Match.finalized 플래그로 1회 보장.
     */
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

        // race window: 다른 인스턴스도 동시에 여기 도달 가능 — RaFall 패턴 그대로
        matchRepository.save(match.markFinalized(Instant.now()));

        roomScheduler.cancelScheduledTask(roomId);  // host 인스턴스에서만 의미 있음

        List<DrillDownPlayer> players = playerRepository.findAllByRoomId(roomId);
        List<DrillDownPlayer> sorted = players.stream()
                .sorted(Comparator.comparingInt(DrillDownPlayer::score).reversed())
                .toList();

        // 1224 ranking + 누적 점수 통일 변환 (RankBasedScoreCalculator)
        // n은 현재 방 참가자 수 — 동점 시에도 N-rank+1 공식으로 변환점수 계산.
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
                        r.entry().finalDepth(),
                        r.rank(),
                        r.entry().score()
                ))
                .toList();

        DrillDownEndResponse payload = new DrillDownEndResponse(entries, System.currentTimeMillis());
        roomPublisher.publish(RoomPublishTask.of(BROADCAST, DRILL_DOWN_END, roomId, null, payload));

        log.info("DrillDown 종료 room={} winner={}",
                roomId,
                entries.isEmpty() ? "없음"
                        : entries.get(0).nickname() + "(" + entries.get(0).score() + "점)");

        cleanupRedis(roomId);

        // minigame-result 카드 7초 후 누적 점수 화면으로 진행.
        roomScheduler.scheduleTask(
                roomId,
                FINAL_RESULT_HOLD_SECONDS,
                () -> eventPublisher.publishEvent(new GameEndedEvent(roomId))
        );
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

    /** 음수 / MAX 초과 클램프. */
    private int clampDepth(int v) {
        if (v < 0) return 0;
        return Math.min(v, DrillDownConstants.MAX_REASONABLE_DEPTH);
    }

    private String lookupNickname(Long userId) {
        return guestRepository.findById(userId).map(Guest::nickname).orElse("?");
    }
}
