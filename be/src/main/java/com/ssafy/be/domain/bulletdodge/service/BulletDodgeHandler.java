package com.ssafy.be.domain.bulletdodge.service;

import com.ssafy.be.domain.bulletdodge.constant.BulletDodgeConstants;
import com.ssafy.be.domain.bulletdodge.domain.model.BulletDodgeParticipant;
import com.ssafy.be.domain.bulletdodge.domain.model.BulletDodgeSession;
import com.ssafy.be.domain.bulletdodge.dto.response.BulletDodgeEndResponse;
import com.ssafy.be.domain.bulletdodge.dto.response.BulletDodgeStartResponse;
import com.ssafy.be.domain.bulletdodge.dto.response.BulletDodgeUpdateResponse;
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
import static com.ssafy.be.global.websocket.publisher.type.RoomEventType.BULLET_DODGE_END;
import static com.ssafy.be.global.websocket.publisher.type.RoomEventType.BULLET_DODGE_START;
import static com.ssafy.be.global.websocket.publisher.type.RoomEventType.BULLET_DODGE_UPDATE;

/**
 * BulletDodge 라운드 라이프사이클 (GameHandler 구현).
 *
 * 흐름:
 *   init  → 이전 잔재 정리
 *   start → seed 생성, BULLET_DODGE_START broadcast, GAME_DURATION_SEC 후 강제 종료 예약
 *   onDeath/onClear → atomic 처리 + BULLET_DODGE_UPDATE broadcast,
 *                     전원 결과 확정이면 즉시 end 진입
 *   end   → 점수 계산 + RoomTotalScoreRepository 누적 + BULLET_DODGE_END broadcast
 *           + 세션/스케줄러 정리 + GameEndedEvent 발행
 *
 * end()는 정상 흐름(전원 결과 확정)과 timeout(60초 경과) 두 경로에서 호출되므로 멱등 처리.
 */
@Slf4j
@Service
@RequiredArgsConstructor
@SuppressWarnings("unchecked") // RoomPublishTask.of()가 raw type 반환 (framework)
public class BulletDodgeHandler implements GameHandler {

    /** 게임 종료 후 minigame-result 화면(자체 최종 랭킹) 노출 시간(초). PLUM/CARROT 패턴 통일. */
    private static final int FINAL_RESULT_HOLD_SECONDS = 7;

    private final BulletDodgeSessionManager sessionManager;
    private final BulletDodgeSessionRegistry sessionRegistry;
    private final RoomScheduler roomScheduler;
    private final RoomPublisher roomPublisher;
    private final RoomTotalScoreRepository totalScoreRepository;
    private final RoomParticipantRepository roomParticipantRepository;
    private final GuestRepository guestRepository;
    private final ApplicationEventPublisher eventPublisher;

    @Override
    public GameType getType() {
        return GameType.BULLET_DODGE;
    }

    @Override
    public void init(Room room) {
        // 이전 라운드 잔재(예: 비정상 종료)를 정리
        sessionManager.remove(room.roomId());
    }

    @Override
    public void start(Room room, long scheduledStartAt) {
        long seed = ThreadLocalRandom.current().nextLong();
        // scheduledStartAt: GameService에서 단일 소스로 전달된 게임 시작 절대 시각(epoch ms).
        // FE App.tsx는 이 시각까지 IntroOverlay를 노출하고, 그 후에 BulletDodge를 마운트한다.
        Instant gameStartsAt = Instant.ofEpochMilli(scheduledStartAt);

        // room.participantCount()는 호스트 중복 카운트(생성 시 +1, joinRoom에서 +1) 버그가 있어
        // 실제 등록된 참가자 수로 직접 계산. 솔로 플레이가 1/1로 정상 종료되도록 보장.
        int actualParticipantCount = roomParticipantRepository.findAll(room.roomId()).size();

        BulletDodgeSession session = sessionManager.create(new BulletDodgeSession(
                room.roomId(), seed, gameStartsAt, actualParticipantCount
        ));

        BulletDodgeStartResponse payload = new BulletDodgeStartResponse(
                room.roomId(),
                Instant.now().toEpochMilli(),
                scheduledStartAt,
                seed,
                BulletDodgeConstants.GAME_DURATION_SEC,
                BulletDodgeConstants.PHASE_DURATION_SEC
        );
        roomPublisher.publish(RoomPublishTask.of(BROADCAST, BULLET_DODGE_START, room.roomId(), null, payload));

        // 강제 종료 스케줄: scheduledStartAt 도달까지의 잔여 시간 + FE IntroOverlay(5s) + 플레이(60s).
        // FE의 카운트다운(3-2-1)은 IntroOverlay 안에 포함되므로 별도 가산 안 함.
        // 전원이 일찍 끝나면 onDeath/onClear에서 cancel 후 즉시 end.
        long remainingUntilStartMs = Math.max(0L, scheduledStartAt - System.currentTimeMillis());
        int forceEndDelaySec = (int) Math.ceil(remainingUntilStartMs / 1000.0)
                + BulletDodgeConstants.FE_INTRO_OVERLAY_SEC
                + BulletDodgeConstants.GAME_DURATION_SEC;
        roomScheduler.scheduleTask(room.roomId(), forceEndDelaySec, () -> end(room));

        log.info("BulletDodge 시작 room={} seed={} expected={}",
                room.roomId(), seed, session.expectedParticipantCount());
    }

    @Override
    public void end(Room room) {
        terminate(room.roomId());
    }

    // ============================================================
    //  GameEventHandler에서 호출하는 진입점
    // ============================================================

    public void onDeath(String roomId, Long userId, double survivalTimeSec) {
        bindCurrentSession(roomId, userId);
        sessionManager.find(roomId).ifPresent(session -> {
            String nickname = lookupNickname(userId);
            double clamped = clampSurvivalTime(session, survivalTimeSec);

            boolean applied = session.markDead(userId, nickname, clamped);
            if (!applied) {
                log.debug("사망 보고 무시(이미 종료) room={} user={}", roomId, userId);
                return;
            }

            broadcastUpdate(session, userId, nickname, clamped, false);

            if (session.isAllFinished()) {
                terminate(roomId);
            }
        });
    }

    /**
     * GameHandler.handleResync 구현 — Shell의 ROOM_RESYNC 처리에서 호출됨.
     * 활성 세션이 있으면 그 사용자에게 PRIVATE으로 START 재발행하고 true.
     * 없으면(start 전 / end 후) false — Shell이 PRIVATE GAME_LOAD를 안 보내고 다음 broadcast 기다리게.
     */
    @Override
    public boolean handleResync(String roomId, Long userId) {
        if (sessionManager.find(roomId).isEmpty()) return false;
        handleReady(roomId, userId);
        return true;
    }

    /**
     * 클라가 BULLET_DODGE_READY 송신 시 호출.
     * 세션이 있으면 그 클라이언트에게 PRIVATE으로 START 재발행 — start() BROADCAST를
     * 놓친 늦깎이 마운트(예: between-games 5초 후 마운트되는 2번째+ 게임) 보장용.
     */
    public void handleReady(String roomId, Long userId) {
        bindCurrentSession(roomId, userId);
        sessionManager.find(roomId).ifPresentOrElse(
                session -> {
                    BulletDodgeStartResponse payload = new BulletDodgeStartResponse(
                            roomId,
                            Instant.now().toEpochMilli(),
                            session.startedAt().toEpochMilli(),
                            session.seed(),
                            BulletDodgeConstants.GAME_DURATION_SEC,
                            BulletDodgeConstants.PHASE_DURATION_SEC
                    );
                    roomPublisher.publish(RoomPublishTask.of(
                            PRIVATE, BULLET_DODGE_START, roomId, userId, payload
                    ));
                    log.debug("BulletDodge READY 처리: room={} user={}", roomId, userId);
                },
                () -> log.debug("BulletDodge READY 무시(세션 없음, start 전): room={} user={}", roomId, userId)
        );
    }

    public void onClear(String roomId, Long userId) {
        bindCurrentSession(roomId, userId);
        sessionManager.find(roomId).ifPresent(session -> {
            String nickname = lookupNickname(userId);

            boolean applied = session.markCleared(userId, nickname);
            if (!applied) {
                log.debug("클리어 보고 무시(이미 종료) room={} user={}", roomId, userId);
                return;
            }

            broadcastUpdate(session, userId, nickname,
                    BulletDodgeConstants.CLEAR_SURVIVAL_TIME_SEC, true);

            if (session.isAllFinished()) {
                terminate(roomId);
            }
        });
    }

    /**
     * WebSocket 세션 disconnect 처리. CARROT/PLUM/MIRROR 패턴.
     * disconnect한 사용자를 markDead(0초)로 등록하여 isAllFinished 조건 트리거 → GAME_END 누락 방어.
     */
    public void handleDisconnect(String sessionId) {
        BulletDodgeSessionRegistry.SessionBinding binding = sessionRegistry.remove(sessionId);
        if (binding == null) return;

        if (sessionRegistry.hasActiveSession(binding.roomId(), binding.userId())) {
            return;  // 멀티 탭: 다른 active 세션 남아있음
        }

        String roomId = binding.roomId();
        Long userId = binding.userId();

        sessionManager.find(roomId).ifPresent(session -> {
            String nickname = lookupNickname(userId);
            // 이미 finish된 사용자면 markDead가 false 반환 → 추가 처리 없음 (멱등)
            boolean applied = session.markDead(userId, nickname, 0.0);
            if (!applied) {
                log.debug("disconnect 무시(이미 종료) room={} user={}", roomId, userId);
                return;
            }

            broadcastUpdate(session, userId, nickname, 0.0, false);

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
     * 라운드 종료 처리. 정상 전원 종료와 60초 timeout 두 경로에서 호출되므로 멱등 보장.
     * sessionManager.remove() 자체가 atomic하므로 두 번째 호출자는 빈 Optional을 받고 즉시 빠짐.
     */
    private void terminate(String roomId) {
        Optional<BulletDodgeSession> removed = sessionManager.remove(roomId);
        if (removed.isEmpty()) {
            log.debug("terminate 중복 호출(이미 종료됨) room={}", roomId);
            return;
        }
        BulletDodgeSession session = removed.get();

        roomScheduler.cancelScheduledTask(roomId);

        // 점수 계산 + 응답 조립
        List<BulletDodgeEndResponse.RankEntry> entries = computeRankings(session);

        // 누적 점수 저장소(공통)에 rank-inverse 통일 변환 후 기록.
        // 동점자 1224 ranking은 computeRankings에서 처리 — entries.rank()가 이미 1224 적용 상태.
        int n = roomParticipantRepository.findAll(roomId).size();
        for (BulletDodgeEndResponse.RankEntry e : entries) {
            totalScoreRepository.save(roomId, e.userId(), RankBasedScoreCalculator.convert(e.rank(), n));
        }

        BulletDodgeEndResponse payload = new BulletDodgeEndResponse(entries, System.currentTimeMillis());
        roomPublisher.publish(RoomPublishTask.of(BROADCAST, BULLET_DODGE_END, roomId, null, payload));

        log.info("BulletDodge 종료 room={} winner={}",
                roomId,
                entries.isEmpty() ? "없음"
                        : entries.get(0).nickname() + "(" + entries.get(0).score() + "점)");

        // 게임 자체 최종 결과(minigame-result) 카드를 7초 보여준 뒤 누적 점수 화면(GAME_INTERMEDIATE_RANK)으로 진행.
        // 위 cancelScheduledTask로 안전망 task가 비워진 뒤 새 hold task가 등록됨.
        roomScheduler.scheduleTask(
                roomId,
                FINAL_RESULT_HOLD_SECONDS,
                () -> eventPublisher.publishEvent(new GameEndedEvent(roomId))
        );
    }

    /**
     * 점수 산정. 생존시간 내림차순 → 스포츠 랭킹(공동 N등 k명 → 다음 N+k등)
     * → 점수 = expectedParticipantCount − (rank − 1).
     */
    public List<BulletDodgeEndResponse.RankEntry> computeRankings(BulletDodgeSession session) {
        int total = session.expectedParticipantCount();
        if (total == 0) return List.of();

        // 시간 내림차순 정렬 (alive로 등록된 미완료자는 0초로 처리)
        List<BulletDodgeParticipant> sorted = new ArrayList<>(session.participants());
        sorted.sort(Comparator.comparingDouble(
                (BulletDodgeParticipant p) -> p.survivalTimeSec() == null ? 0.0 : p.survivalTimeSec()
        ).reversed());

        List<BulletDodgeEndResponse.RankEntry> entries = new ArrayList<>(sorted.size());
        int currentRank = 1;
        int sameScoreCount = 0;
        Double prevTime = null;

        for (BulletDodgeParticipant p : sorted) {
            double t = p.survivalTimeSec() == null ? 0.0 : p.survivalTimeSec();

            if (prevTime != null && Double.compare(prevTime, t) == 0) {
                sameScoreCount++;
            } else {
                currentRank += sameScoreCount;
                sameScoreCount = 1;
            }

            int score = total - (currentRank - 1);

            entries.add(new BulletDodgeEndResponse.RankEntry(
                    p.userId(), p.nickname(), t, currentRank, score, p.cleared()
            ));
            prevTime = t;
        }
        return entries;
    }

    private void broadcastUpdate(BulletDodgeSession session, Long userId,
                                  String nickname, double survivalTimeSec, boolean cleared) {
        BulletDodgeUpdateResponse payload = new BulletDodgeUpdateResponse(
                session.finishedCount(),
                session.expectedParticipantCount(),
                userId,
                nickname,
                survivalTimeSec,
                cleared
        );
        roomPublisher.publish(RoomPublishTask.of(
                BROADCAST, BULLET_DODGE_UPDATE, session.sessionId(), null, payload
        ));
    }

    /**
     * 클라가 신고한 survivalTime을 서버 경과시간 기준으로 검증.
     * 너무 큰 값은 GAME_DURATION_SEC + 허용 오차로 클램프 (치트 방지).
     */
    private double clampSurvivalTime(BulletDodgeSession session, double reported) {
        double serverElapsed = (System.currentTimeMillis() - session.startedAt().toEpochMilli()) / 1000.0;
        double allowed = serverElapsed + BulletDodgeConstants.SURVIVAL_TIME_TOLERANCE_SEC;
        double clampedToAllowed = Math.min(reported, allowed);
        return Math.max(0.0, Math.min(clampedToAllowed, BulletDodgeConstants.GAME_DURATION_SEC));
    }

    private String lookupNickname(Long userId) {
        return guestRepository.findById(userId).map(Guest::nickname).orElse("?");
    }
}
