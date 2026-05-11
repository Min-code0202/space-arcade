package com.ssafy.be.domain.drilldown.service;

import com.ssafy.be.domain.drilldown.constant.DrillDownConstants;
import com.ssafy.be.domain.drilldown.domain.model.DrillDownParticipant;
import com.ssafy.be.domain.drilldown.domain.model.DrillDownSession;
import com.ssafy.be.domain.drilldown.dto.response.DrillDownEndResponse;
import com.ssafy.be.domain.drilldown.dto.response.DrillDownStartResponse;
import com.ssafy.be.domain.drilldown.dto.response.DrillDownUpdateResponse;
import com.ssafy.be.domain.game.entity.type.GameType;
import com.ssafy.be.domain.game.event.GameEndedEvent;
import com.ssafy.be.domain.game.service.GameHandler;
import com.ssafy.be.domain.room.model.Room;
import com.ssafy.be.domain.room.repository.RoomParticipantRepository;
import com.ssafy.be.domain.room.repository.RoomTotalScoreRepository;
import com.ssafy.be.domain.room.scheduler.RoomScheduler;
import com.ssafy.be.domain.room.util.RankBasedScoreCalculator;
import com.ssafy.be.domain.user.model.Guest;
import com.ssafy.be.domain.user.repository.GuestRepository;
import com.ssafy.be.global.websocket.dto.RoomPublishTask;
import com.ssafy.be.global.websocket.publisher.RoomPublisher;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.context.ApplicationEventPublisher;
import org.springframework.messaging.simp.SimpAttributesContextHolder;
import org.springframework.stereotype.Service;

import java.time.Instant;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.List;
import java.util.Optional;
import java.util.concurrent.ThreadLocalRandom;

import static com.ssafy.be.global.websocket.publisher.type.DestType.BROADCAST;
import static com.ssafy.be.global.websocket.publisher.type.DestType.PRIVATE;
import static com.ssafy.be.global.websocket.publisher.type.RoomEventType.DRILL_DOWN_END;
import static com.ssafy.be.global.websocket.publisher.type.RoomEventType.DRILL_DOWN_START;
import static com.ssafy.be.global.websocket.publisher.type.RoomEventType.DRILL_DOWN_UPDATE;

/**
 * DrillDown 라운드 라이프사이클 (GameHandler 구현).
 *
 * 흐름:
 *   init  → 이전 잔재 정리
 *   start → seed 생성, DRILL_DOWN_START broadcast, GAME_DURATION_SEC 후 강제 종료 예약
 *   onProgress → 세션 내부 깊이 갱신 (broadcast 없음)
 *   onFinish → atomic 처리 + DRILL_DOWN_UPDATE broadcast,
 *              전원 결과 확정이면 즉시 end 진입
 *   end   → 점수 계산 + RoomTotalScoreRepository 누적 + DRILL_DOWN_END broadcast
 *           + 세션/스케줄러 정리 + GameEndedEvent 발행
 *
 * end()는 정상(전원 종료)과 timeout(60초 경과) 두 경로에서 호출되므로 멱등 처리.
 */
@Slf4j
@Service
@RequiredArgsConstructor
@SuppressWarnings("unchecked") // RoomPublishTask.of()가 raw type 반환 (framework)
public class DrillDownHandler implements GameHandler {

    /** 게임 종료 후 minigame-result 화면(자체 최종 랭킹) 노출 시간(초). 다른 게임과 통일. */
    private static final int FINAL_RESULT_HOLD_SECONDS = 7;

    private final DrillDownSessionManager sessionManager;
    private final DrillDownSessionRegistry sessionRegistry;
    private final RoomScheduler roomScheduler;
    private final RoomPublisher roomPublisher;
    private final RoomTotalScoreRepository totalScoreRepository;
    private final RoomParticipantRepository roomParticipantRepository;
    private final GuestRepository guestRepository;
    private final ApplicationEventPublisher eventPublisher;

    @Override
    public GameType getType() {
        return GameType.DRILL_DOWN;
    }

    @Override
    public void init(Room room) {
        sessionManager.remove(room.roomId());
    }

    @Override
    public void start(Room room, long scheduledStartAt) {
        long seed = ThreadLocalRandom.current().nextLong();
        Instant gameStartsAt = Instant.ofEpochMilli(scheduledStartAt);

        // room.participantCount() 중복 카운트 회피용 — 실제 등록 수로 계산.
        int actualParticipantCount = roomParticipantRepository.findAll(room.roomId()).size();

        DrillDownSession session = sessionManager.create(new DrillDownSession(
                room.roomId(), seed, gameStartsAt, actualParticipantCount
        ));

        DrillDownStartResponse payload = new DrillDownStartResponse(
                room.roomId(),
                Instant.now().toEpochMilli(),
                scheduledStartAt,
                seed,
                DrillDownConstants.GAME_DURATION_SEC
        );
        roomPublisher.publish(RoomPublishTask.of(BROADCAST, DRILL_DOWN_START, room.roomId(), null, payload));

        // 강제 종료 스케줄: 잔여 시작 시간 + FE IntroOverlay(5s) + 플레이(60s).
        long remainingUntilStartMs = Math.max(0L, scheduledStartAt - System.currentTimeMillis());
        int forceEndDelaySec = (int) Math.ceil(remainingUntilStartMs / 1000.0)
                + DrillDownConstants.FE_INTRO_OVERLAY_SEC
                + DrillDownConstants.GAME_DURATION_SEC;
        roomScheduler.scheduleTask(room.roomId(), forceEndDelaySec, () -> end(room));

        log.info("DrillDown 시작 room={} seed={} expected={}",
                room.roomId(), seed, session.expectedParticipantCount());
    }

    @Override
    public void end(Room room) {
        terminate(room.roomId());
    }

    // ============================================================
    //  GameEventHandler에서 호출하는 진입점
    // ============================================================

    /**
     * 진행 깊이 보고 처리. 세션 내부 currentDepth만 갱신, broadcast 없음.
     * 미등록 사용자면 alive로 자동 추가.
     */
    public void onProgress(String roomId, Long userId, int currentDepth) {
        bindCurrentSession(roomId, userId);
        sessionManager.find(roomId).ifPresent(session -> {
            int clamped = clampDepth(currentDepth);
            String nickname = lookupNickname(userId);
            session.recordProgress(userId, nickname, clamped);
        });
    }

    /**
     * 최종 결과 보고 처리. UPDATE broadcast + 전원 종료 시 즉시 end.
     */
    public void onFinish(String roomId, Long userId, int finalDepth, int mineralBonusDepth, int score) {
        bindCurrentSession(roomId, userId);
        sessionManager.find(roomId).ifPresent(session -> {
            String nickname = lookupNickname(userId);

            int clampedFinal = clampDepth(finalDepth);
            int clampedBonus = clampDepth(mineralBonusDepth);
            // 서버 검증: score는 finalDepth + bonus와 일치해야 함. 불일치 시 서버 계산 우선.
            int verifiedScore = clampedFinal + clampedBonus;
            if (score != verifiedScore) {
                log.warn("DrillDown score 불일치 room={} user={} reported={} expected={}",
                        roomId, userId, score, verifiedScore);
            }

            boolean applied = session.markFinished(userId, nickname, clampedFinal, clampedBonus, verifiedScore);
            if (!applied) {
                log.debug("FINISH 보고 무시(이미 종료) room={} user={}", roomId, userId);
                return;
            }

            broadcastUpdate(session, userId, nickname, clampedFinal);

            if (session.isAllFinished()) {
                terminate(roomId);
            }
        });
    }

    @Override
    public boolean handleResync(String roomId, Long userId) {
        if (sessionManager.find(roomId).isEmpty()) return false;
        handleReady(roomId, userId);
        return true;
    }

    /**
     * 클라가 DRILL_DOWN_READY 송신 시 호출.
     * 세션이 있으면 그 클라이언트에게 PRIVATE으로 START 재발행.
     */
    public void handleReady(String roomId, Long userId) {
        bindCurrentSession(roomId, userId);
        sessionManager.find(roomId).ifPresentOrElse(
                session -> {
                    DrillDownStartResponse payload = new DrillDownStartResponse(
                            roomId,
                            Instant.now().toEpochMilli(),
                            session.startedAt().toEpochMilli(),
                            session.seed(),
                            DrillDownConstants.GAME_DURATION_SEC
                    );
                    roomPublisher.publish(RoomPublishTask.of(
                            PRIVATE, DRILL_DOWN_START, roomId, userId, payload
                    ));
                    log.debug("DrillDown READY 처리: room={} user={}", roomId, userId);
                },
                () -> log.debug("DrillDown READY 무시(세션 없음, start 전): room={} user={}", roomId, userId)
        );
    }

    /**
     * WebSocket 세션 disconnect 처리.
     * 보고 없는 사용자를 markFinished(0)로 등록하여 isAllFinished 조건 트리거.
     */
    public void handleDisconnect(String sessionId) {
        DrillDownSessionRegistry.SessionBinding binding = sessionRegistry.remove(sessionId);
        if (binding == null) return;

        if (sessionRegistry.hasActiveSession(binding.roomId(), binding.userId())) {
            return;  // 멀티탭: 다른 active 세션 남아있음
        }

        String roomId = binding.roomId();
        Long userId = binding.userId();

        sessionManager.find(roomId).ifPresent(session -> {
            String nickname = lookupNickname(userId);
            boolean applied = session.markFinished(userId, nickname, 0, 0, 0);
            if (!applied) {
                log.debug("disconnect 무시(이미 종료) room={} user={}", roomId, userId);
                return;
            }

            broadcastUpdate(session, userId, nickname, 0);

            if (session.isAllFinished()) {
                terminate(roomId);
            }
        });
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
     * 라운드 종료 처리. 정상 전원 종료와 60초 timeout 두 경로에서 호출되므로 멱등.
     * sessionManager.remove() 자체가 atomic.
     */
    private void terminate(String roomId) {
        Optional<DrillDownSession> removed = sessionManager.remove(roomId);
        if (removed.isEmpty()) {
            log.debug("terminate 중복 호출(이미 종료됨) room={}", roomId);
            return;
        }
        DrillDownSession session = removed.get();

        roomScheduler.cancelScheduledTask(roomId);

        List<DrillDownEndResponse.RankEntry> entries = computeRankings(session);

        int n = roomParticipantRepository.findAll(roomId).size();
        for (DrillDownEndResponse.RankEntry e : entries) {
            totalScoreRepository.save(roomId, e.userId(), RankBasedScoreCalculator.convert(e.rank(), n));
        }

        DrillDownEndResponse payload = new DrillDownEndResponse(entries, System.currentTimeMillis());
        roomPublisher.publish(RoomPublishTask.of(BROADCAST, DRILL_DOWN_END, roomId, null, payload));

        log.info("DrillDown 종료 room={} winner={}",
                roomId,
                entries.isEmpty() ? "없음"
                        : entries.get(0).nickname() + "(" + entries.get(0).score() + "점)");

        // minigame-result 카드 7초 후 누적 점수 화면으로 진행.
        roomScheduler.scheduleTask(
                roomId,
                FINAL_RESULT_HOLD_SECONDS,
                () -> eventPublisher.publishEvent(new GameEndedEvent(roomId))
        );
    }

    /**
     * 점수 산정. score 내림차순 정렬 후 1224 ranking.
     * 동점은 같은 등수, 다음 등수는 인원수만큼 건너뜀.
     */
    public List<DrillDownEndResponse.RankEntry> computeRankings(DrillDownSession session) {
        int total = session.expectedParticipantCount();
        if (total == 0) return List.of();

        List<DrillDownParticipant> sorted = new ArrayList<>(session.participants());
        sorted.sort(Comparator.comparingInt(DrillDownParticipant::score).reversed());

        List<DrillDownEndResponse.RankEntry> entries = new ArrayList<>(sorted.size());
        int currentRank = 1;
        int sameScoreCount = 0;
        Integer prevScore = null;

        for (DrillDownParticipant p : sorted) {
            int s = p.score();

            if (prevScore != null && prevScore == s) {
                sameScoreCount++;
            } else {
                currentRank += sameScoreCount;
                sameScoreCount = 1;
            }

            // 합산 점수는 RankBasedScoreCalculator로 다시 변환되므로 여기 score는 게임 자체 점수 그대로.
            int finalDepth = p.finalDepth() == null ? 0 : p.finalDepth();
            entries.add(new DrillDownEndResponse.RankEntry(
                    p.userId(), p.nickname(), finalDepth, currentRank, s
            ));
            prevScore = s;
        }
        return entries;
    }

    private void broadcastUpdate(DrillDownSession session, Long userId,
                                  String nickname, int finalDepth) {
        DrillDownUpdateResponse payload = new DrillDownUpdateResponse(
                session.finishedCount(),
                session.expectedParticipantCount(),
                userId,
                nickname,
                finalDepth
        );
        roomPublisher.publish(RoomPublishTask.of(
                BROADCAST, DRILL_DOWN_UPDATE, session.sessionId(), null, payload
        ));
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
