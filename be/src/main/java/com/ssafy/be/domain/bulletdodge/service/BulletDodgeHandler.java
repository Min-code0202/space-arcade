package com.ssafy.be.domain.bulletdodge.service;

import com.ssafy.be.domain.bulletdodge.constant.BulletDodgeConstants;
import com.ssafy.be.domain.bulletdodge.dto.response.BulletDodgeEndResponse;
import com.ssafy.be.domain.bulletdodge.dto.response.BulletDodgeStartResponse;
import com.ssafy.be.domain.bulletdodge.dto.response.BulletDodgeUpdateResponse;
import com.ssafy.be.domain.bulletdodge.model.BulletDodgeMatch;
import com.ssafy.be.domain.bulletdodge.model.BulletDodgePlayer;
import com.ssafy.be.domain.bulletdodge.repository.BulletDodgeMatchRepository;
import com.ssafy.be.domain.bulletdodge.repository.BulletDodgePlayerRepository;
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
 * [멀티 인스턴스 대응 — Redis 기반]
 *   Match / Player 상태는 Redis. 이전 BulletDodgeSession(in-memory ConcurrentMap) 대체.
 *   로드밸런싱 환경에서 사망/클리어 이벤트가 어느 BE에서 발생해도 모든 BE가 같은 상태를 본다.
 *   isAllFinished()를 Redis 기준으로 판정해 다른 BE의 결과도 카운트.
 *
 * [멱등 종료]
 *   match.finalized 플래그 — read-check-write race 허용. terminate가 두 BE에서 동시 호출돼도
 *   첫 번째만 broadcast, 두 번째는 무시. RaFall/FrogHop 패턴과 동일.
 */
@Slf4j
@Service
@RequiredArgsConstructor
@SuppressWarnings("unchecked") // RoomPublishTask.of()가 raw type 반환 (framework)
public class BulletDodgeHandler implements GameHandler {

    /** 게임 종료 후 minigame-result 화면 노출 시간(초). */
    private static final int FINAL_RESULT_HOLD_SECONDS = 7;

    private final BulletDodgeMatchRepository matchRepository;
    private final BulletDodgePlayerRepository playerRepository;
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
        // 이전 라운드 잔재 정리 (비정상 종료 등으로 Redis에 남았을 경우)
        matchRepository.delete(room.roomId());
        playerRepository.deleteAll(room.roomId());
    }

    @Override
    public void start(Room room, long scheduledStartAt) {
        long seed = ThreadLocalRandom.current().nextLong();
        Instant gameStartsAt = Instant.ofEpochMilli(scheduledStartAt);

        // room.participantCount() 호스트 중복 카운트 버그 회피 — 실제 등록된 참가자 수
        int actualParticipantCount = roomParticipantRepository.findAll(room.roomId()).size();

        BulletDodgeMatch match = BulletDodgeMatch.create(
                room.roomId(), seed, gameStartsAt, actualParticipantCount
        );
        matchRepository.save(match);

        BulletDodgeStartResponse payload = new BulletDodgeStartResponse(
                room.roomId(),
                Instant.now().toEpochMilli(),
                scheduledStartAt,
                seed,
                BulletDodgeConstants.GAME_DURATION_SEC,
                BulletDodgeConstants.PHASE_DURATION_SEC
        );
        roomPublisher.publish(RoomPublishTask.of(BROADCAST, BULLET_DODGE_START, room.roomId(), null, payload));

        // 강제 종료 스케줄 (스케줄러 자체는 BE-local이지만 첫 timeout에 도달한 BE가 terminate 호출 →
        // finalized 플래그가 다른 BE의 중복을 막음)
        long remainingUntilStartMs = Math.max(0L, scheduledStartAt - System.currentTimeMillis());
        int forceEndDelaySec = (int) Math.ceil(remainingUntilStartMs / 1000.0)
                + BulletDodgeConstants.FE_INTRO_OVERLAY_SEC
                + BulletDodgeConstants.GAME_DURATION_SEC;
        roomScheduler.scheduleTask(room.roomId(), forceEndDelaySec, () -> end(room));

        log.info("BulletDodge 시작 room={} seed={} expected={}",
                room.roomId(), seed, actualParticipantCount);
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
        Optional<BulletDodgeMatch> maybeMatch = matchRepository.findByRoomId(roomId);
        if (maybeMatch.isEmpty()) return;
        BulletDodgeMatch match = maybeMatch.get();

        String nickname = lookupNickname(userId);
        double clamped = clampSurvivalTime(match, survivalTimeSec);

        BulletDodgePlayer existing = playerRepository.findByRoomIdAndUserId(roomId, userId)
                .orElseGet(() -> BulletDodgePlayer.alive(userId, nickname));
        if (existing.finished()) {
            log.debug("사망 보고 무시(이미 종료) room={} user={}", roomId, userId);
            return;
        }
        playerRepository.save(roomId, existing.markDead(clamped));

        broadcastUpdate(roomId, match, userId, nickname, clamped, false);

        if (playerRepository.isAllFinished(roomId, match.expectedParticipantCount())) {
            terminate(roomId);
        }
    }

    public void onClear(String roomId, Long userId) {
        bindCurrentSession(roomId, userId);
        Optional<BulletDodgeMatch> maybeMatch = matchRepository.findByRoomId(roomId);
        if (maybeMatch.isEmpty()) return;
        BulletDodgeMatch match = maybeMatch.get();

        String nickname = lookupNickname(userId);

        BulletDodgePlayer existing = playerRepository.findByRoomIdAndUserId(roomId, userId)
                .orElseGet(() -> BulletDodgePlayer.alive(userId, nickname));
        if (existing.finished()) {
            log.debug("클리어 보고 무시(이미 종료) room={} user={}", roomId, userId);
            return;
        }
        playerRepository.save(roomId, existing.markCleared(BulletDodgeConstants.CLEAR_SURVIVAL_TIME_SEC));

        broadcastUpdate(roomId, match, userId, nickname,
                BulletDodgeConstants.CLEAR_SURVIVAL_TIME_SEC, true);

        if (playerRepository.isAllFinished(roomId, match.expectedParticipantCount())) {
            terminate(roomId);
        }
    }

    /**
     * GameHandler.handleResync 구현 — ROOM_RESYNC 흐름에서 호출. 활성 match가 있으면
     * 그 사용자에게 PRIVATE START 재발행.
     */
    @Override
    public boolean handleResync(String roomId, Long userId) {
        if (matchRepository.findByRoomId(roomId).isEmpty()) return false;
        handleReady(roomId, userId);
        return true;
    }

    /**
     * 클라가 BULLET_DODGE_READY 송신 시 호출. between-games 후 늦깎이 mount 보장용.
     */
    public void handleReady(String roomId, Long userId) {
        bindCurrentSession(roomId, userId);
        matchRepository.findByRoomId(roomId).ifPresentOrElse(
                match -> {
                    BulletDodgeStartResponse payload = new BulletDodgeStartResponse(
                            roomId,
                            Instant.now().toEpochMilli(),
                            match.startedAt().toEpochMilli(),
                            match.seed(),
                            BulletDodgeConstants.GAME_DURATION_SEC,
                            BulletDodgeConstants.PHASE_DURATION_SEC
                    );
                    roomPublisher.publish(RoomPublishTask.of(
                            PRIVATE, BULLET_DODGE_START, roomId, userId, payload
                    ));
                    log.debug("BulletDodge READY 처리: room={} user={}", roomId, userId);
                },
                () -> log.debug("BulletDodge READY 무시(match 없음): room={} user={}", roomId, userId)
        );
    }

    /**
     * WebSocket 세션 disconnect 처리. disconnect한 사용자를 markDead(0초)로 등록 → isAllFinished
     * 조건 트리거 → GAME_END 누락 방어.
     */
    public void handleDisconnect(String sessionId) {
        BulletDodgeSessionRegistry.SessionBinding binding = sessionRegistry.remove(sessionId);
        if (binding == null) return;

        if (sessionRegistry.hasActiveSession(binding.roomId(), binding.userId())) {
            return;  // 멀티 탭
        }

        String roomId = binding.roomId();
        Long userId = binding.userId();

        Optional<BulletDodgeMatch> maybeMatch = matchRepository.findByRoomId(roomId);
        if (maybeMatch.isEmpty()) return;
        BulletDodgeMatch match = maybeMatch.get();

        String nickname = lookupNickname(userId);

        BulletDodgePlayer existing = playerRepository.findByRoomIdAndUserId(roomId, userId)
                .orElseGet(() -> BulletDodgePlayer.alive(userId, nickname));
        if (existing.finished()) {
            log.debug("disconnect 무시(이미 종료) room={} user={}", roomId, userId);
            return;
        }
        playerRepository.save(roomId, existing.markDead(0.0));

        broadcastUpdate(roomId, match, userId, nickname, 0.0, false);

        if (playerRepository.isAllFinished(roomId, match.expectedParticipantCount())) {
            terminate(roomId);
        }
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
     * 라운드 종료. 정상(전원 finished)과 timeout 두 경로에서 호출, 둘 다 멱등.
     * Redis match.finalized 플래그로 첫 번째 호출만 broadcast 발행 — 다른 BE의 중복 차단.
     */
    private void terminate(String roomId) {
        Optional<BulletDodgeMatch> maybeMatch = matchRepository.findByRoomId(roomId);
        if (maybeMatch.isEmpty()) {
            log.debug("terminate skip (match 없음) room={}", roomId);
            return;
        }
        BulletDodgeMatch match = maybeMatch.get();
        if (match.finalized()) {
            log.debug("terminate 중복 호출(이미 finalized) room={}", roomId);
            return;
        }
        // Race window 허용 — 두 BE가 동시에 read 후 둘 다 save하면 둘 다 진행되지만,
        // 같은 결과 broadcast이고 totalScoreRepository.save는 idempotent.
        matchRepository.save(match.markFinalized(Instant.now()));

        roomScheduler.cancelScheduledTask(roomId);

        // 점수 계산 + 응답 조립 — Redis player 목록 기준
        List<BulletDodgeEndResponse.RankEntry> entries = computeRankings(roomId, match);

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

        // 7초 후 GameEndedEvent 발행 — 자체 결과 화면 노출
        roomScheduler.scheduleTask(
                roomId,
                FINAL_RESULT_HOLD_SECONDS,
                () -> {
                    // 리소스 정리도 leader BE 1회만
                    matchRepository.delete(roomId);
                    playerRepository.deleteAll(roomId);
                    eventPublisher.publishEvent(new GameEndedEvent(roomId));
                }
        );
    }

    /**
     * 점수 산정. 생존시간 내림차순 → 1224 ranking → 점수 = expectedParticipantCount − (rank − 1).
     */
    public List<BulletDodgeEndResponse.RankEntry> computeRankings(String roomId, BulletDodgeMatch match) {
        int total = match.expectedParticipantCount();
        if (total == 0) return List.of();

        List<BulletDodgePlayer> sorted = new ArrayList<>(playerRepository.findAllByRoomId(roomId));
        sorted.sort(Comparator.comparingDouble(
                (BulletDodgePlayer p) -> p.survivalTimeSec() == null ? 0.0 : p.survivalTimeSec()
        ).reversed());

        List<BulletDodgeEndResponse.RankEntry> entries = new ArrayList<>(sorted.size());
        int currentRank = 1;
        int sameScoreCount = 0;
        Double prevTime = null;

        for (BulletDodgePlayer p : sorted) {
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

    private void broadcastUpdate(String roomId, BulletDodgeMatch match, Long userId,
                                  String nickname, double survivalTimeSec, boolean cleared) {
        BulletDodgeUpdateResponse payload = new BulletDodgeUpdateResponse(
                playerRepository.finishedCount(roomId),
                match.expectedParticipantCount(),
                userId,
                nickname,
                survivalTimeSec,
                cleared
        );
        roomPublisher.publish(RoomPublishTask.of(
                BROADCAST, BULLET_DODGE_UPDATE, roomId, null, payload
        ));
    }

    /**
     * 클라가 신고한 survivalTime을 서버 경과시간 기준으로 검증 (치트 방지).
     */
    private double clampSurvivalTime(BulletDodgeMatch match, double reported) {
        double serverElapsed = (System.currentTimeMillis() - match.startedAt().toEpochMilli()) / 1000.0;
        double allowed = serverElapsed + BulletDodgeConstants.SURVIVAL_TIME_TOLERANCE_SEC;
        double clampedToAllowed = Math.min(reported, allowed);
        return Math.max(0.0, Math.min(clampedToAllowed, BulletDodgeConstants.GAME_DURATION_SEC));
    }

    private String lookupNickname(Long userId) {
        return guestRepository.findById(userId).map(Guest::nickname).orElse("?");
    }
}
