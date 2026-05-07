package com.ssafy.be.domain.spellcasting.service;

import com.ssafy.be.domain.game.entity.type.GameType;
import com.ssafy.be.domain.game.event.GameEndedEvent;
import com.ssafy.be.domain.game.service.GameHandler;
import com.ssafy.be.domain.room.exception.RoomErrorType;
import com.ssafy.be.domain.room.model.Room;
import com.ssafy.be.domain.room.repository.RoomParticipantRepository;
import com.ssafy.be.domain.room.repository.RoomRepository;
import com.ssafy.be.domain.room.repository.RoomTotalScoreRepository;
import com.ssafy.be.domain.room.scheduler.RoomScheduler;
import com.ssafy.be.domain.room.util.RankBasedScoreCalculator;
import com.ssafy.be.global.exception.BusinessException;
import com.ssafy.be.domain.spellcasting.dto.outbound.SpellCastingEndResponse;
import com.ssafy.be.domain.spellcasting.dto.outbound.SpellCastingStartResponse;
import com.ssafy.be.domain.user.model.Guest;
import com.ssafy.be.domain.user.repository.GuestRepository;
import com.ssafy.be.global.websocket.dto.RoomPublishTask;
import com.ssafy.be.global.websocket.publisher.RoomPublisher;
import com.ssafy.be.global.websocket.publisher.type.DestType;
import com.ssafy.be.global.websocket.publisher.type.RoomEventType;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.context.ApplicationEventPublisher;
import org.springframework.data.redis.core.ZSetOperations.TypedTuple;
import org.springframework.messaging.simp.SimpAttributesContextHolder;
import org.springframework.stereotype.Service;

import java.util.ArrayList;
import java.util.HashSet;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.concurrent.ConcurrentHashMap;
import java.util.concurrent.ConcurrentMap;
import java.util.concurrent.ThreadLocalRandom;

/**
 * SPELL_CASTING (마법 영창) 라운드 라이프사이클 (GameHandler 구현).
 *
 * 흐름:
 *   init  → 이전 잔재 정리
 *   start → 공통 seed 생성 + sessionContext 저장 + broadcaster 등록 + 60초 후 종료 예약
 *   onJoin    → 클라가 SPELL_CASTING_JOIN 송신 시:
 *               ZSET/HASH 등록 + PRIVATE으로 START 페이로드 회신 (seed 포함)
 *   onProgress → 점수 누적값 업데이트 (클라 신뢰)
 *   end   → 최종 랭킹 계산 + 누적 점수 저장 + SPELL_CASTING_END broadcast + 정리
 *
 * WordMemory와 다른 점:
 *   - 모든 플레이어에게 동일한 seed (개인 셔플 X) — 사용자 확정 메커니즘
 *   - SUBMIT 단계 없음 — 1단계는 PROGRESS 누적값 신뢰. 부정행위 방지는 후속 PR.
 *
 * 정상 흐름(타임아웃)과 명시 호출 모두 멱등 보장.
 */
@Slf4j
@Service
@RequiredArgsConstructor
@SuppressWarnings("unchecked") // RoomPublishTask.of()가 raw type 반환 (framework)
public class SpellCastingHandler implements GameHandler {

    /** 라운드 길이(초) — FE constants.ts의 ROUND_DURATION_SEC와 맞춤. */
    private static final int DURATION_SEC = 60;

    /**
     * FE 카운트다운(3-2-1) 시간(초). scheduledStartAt 도달 후 본 라운드 시작 전 카운트다운.
     * scheduledStartAt 자체는 GameService.MATCH_START_DELAY_SECONDS로 단일 소스 관리.
     */
    private static final int COUNTDOWN_SEC = 3;

    /** 콤보 배율 캡 — FE의 COMBO_CAP과 맞춤. */
    private static final int COMBO_CAP = 5;

    /** 시퀀스 길이 곡선 파라미터 — FE constants.ts와 맞춤. */
    private static final int SEQUENCE_LENGTH_BASE = 5;
    private static final int SEQUENCE_LENGTH_MAX = 12;
    private static final int SEQUENCE_LENGTH_STEP_DIVISOR = 2;

    /**
     * 게임 종료 후 자체 RoundResultBoard 노출 시간(초). 다른 게임(BULLET/WORD/HEXAGON 등)과 통일.
     * GameEndedEvent 발행을 이 시간만큼 지연시키면 GAME_INTERMEDIATE_RANK 도착 전까지
     * 게임 자체 결과 화면이 그대로 노출됨.
     */
    private static final int FINAL_RESULT_HOLD_SECONDS = 7;

    private final SpellCastingScoreService scoreService;
    private final SpellCastingLeaderboardBroadcaster broadcaster;
    private final SpellCastingSessionRegistry sessionRegistry;
    private final RoomScheduler roomScheduler;
    private final RoomPublisher roomPublisher;
    private final RoomRepository roomRepository;
    private final RoomTotalScoreRepository totalScoreRepository;
    private final RoomParticipantRepository roomParticipantRepository;
    private final GuestRepository guestRepository;
    private final ApplicationEventPublisher eventPublisher;

    /** 라운드 컨텍스트 (메모리). 단일 인스턴스 가정 — 멀티 인스턴스면 Redis로 옮김. */
    private final ConcurrentMap<String, SessionContext> sessions = new ConcurrentHashMap<>();

    private record SessionContext(long seed, long serverStartAt) {}

    @Override
    public GameType getType() {
        return GameType.SPELL_CASTING;
    }

    @Override
    public void init(Room room) {
        sessions.remove(room.roomId());
        scoreService.cleanup(room.roomId());
    }

    @Override
    public void start(Room room, long scheduledStartAt) {
        long seed = ThreadLocalRandom.current().nextLong();
        long serverNowMs = System.currentTimeMillis();
        // scheduledStartAt: GameService에서 단일 소스로 전달된 카운트다운 시작 시각.

        sessions.put(room.roomId(), new SessionContext(seed, scheduledStartAt));
        broadcaster.registerSession(room.roomId());

        // 강제 종료 스케줄: scheduledStartAt 도달까지의 잔여 시간 + FE 카운트다운(3s) + 라운드(60s).
        // FE 카운트다운 시간을 빼먹으면 게임이 ~10초 일찍 종료되는 버그가 발생한다.
        long remainingUntilStartMs = Math.max(0L, scheduledStartAt - serverNowMs);
        int forceEndDelaySec = (int) Math.ceil(remainingUntilStartMs / 1000.0)
                + COUNTDOWN_SEC
                + DURATION_SEC;
        roomScheduler.scheduleTask(room.roomId(), forceEndDelaySec, () -> end(room));

        // BROADCAST + 절대시간 패턴: handler.start 시점에 1회 broadcast.
        // 늦은 클라이언트는 FE에서 catch-up.
        SpellCastingStartResponse payload = new SpellCastingStartResponse(
                room.roomId(),
                serverNowMs,
                scheduledStartAt,
                DURATION_SEC,
                seed,
                COMBO_CAP,
                SEQUENCE_LENGTH_BASE,
                SEQUENCE_LENGTH_MAX,
                SEQUENCE_LENGTH_STEP_DIVISOR
        );
        roomPublisher.publish(RoomPublishTask.of(
                DestType.BROADCAST,
                RoomEventType.SPELL_CASTING_START,
                room.roomId(),
                null,
                payload
        ));

        log.info("SpellCasting 시작 room={} seed={} scheduledStartAt={}",
                room.roomId(), seed, scheduledStartAt);
    }

    @Override
    public void end(Room room) {
        terminate(room);
    }

    // ============================================================
    //  GameEventHandler에서 호출하는 진입점
    // ============================================================

    /**
     * 클라가 SPELL_CASTING_JOIN 송신 시 호출.
     * 점수 등록(ZSET/HASH)만 처리. START는 handler.start()에서 BROADCAST로 이미 발행.
     */
    public void onJoin(String roomId, Long userId) {
        bindCurrentSession(roomId, userId);

        SessionContext ctx = sessions.get(roomId);
        if (ctx == null) {
            log.debug("SpellCasting JOIN 무시(세션 없음) room={} user={}", roomId, userId);
            return;
        }

        String userIdStr = userId.toString();
        String nickname = guestRepository.findById(userId).map(Guest::nickname).orElse("?");

        scoreService.registerPlayer(roomId, userIdStr, nickname);
        broadcaster.addParticipant(roomId, userIdStr);
    }

    /**
     * GameHandler.handleResync 구현 — Shell의 ROOM_RESYNC 흐름에서 호출됨.
     * 활성 세션이 있으면 PRIVATE SPELL_CASTING_START 재발행 + 재참가 처리.
     */
    @Override
    public boolean handleResync(String roomId, Long userId) {
        bindCurrentSession(roomId, userId);

        SessionContext ctx = sessions.get(roomId);
        if (ctx == null) return false;

        // 점수 등록은 멱등 — 재진입이라도 안전
        String userIdStr = userId.toString();
        String nickname = guestRepository.findById(userId).map(Guest::nickname).orElse("?");
        scoreService.registerPlayer(roomId, userIdStr, nickname);
        broadcaster.addParticipant(roomId, userIdStr);

        // start()에서 사용한 seed/scheduledStartAt 그대로 재발행
        SpellCastingStartResponse payload = new SpellCastingStartResponse(
                roomId,
                System.currentTimeMillis(),
                ctx.serverStartAt(),
                DURATION_SEC,
                ctx.seed(),
                COMBO_CAP,
                SEQUENCE_LENGTH_BASE,
                SEQUENCE_LENGTH_MAX,
                SEQUENCE_LENGTH_STEP_DIVISOR
        );
        roomPublisher.publish(RoomPublishTask.of(
                DestType.PRIVATE,
                RoomEventType.SPELL_CASTING_START,
                roomId,
                userId,
                payload
        ));
        return true;
    }

    /**
     * 진행도 보고. 클라 신뢰 — @Valid로 범위만 차단되어 들어옴.
     */
    public void onProgress(String roomId, Long userId, int score) {
        bindCurrentSession(roomId, userId);
        if (sessions.get(roomId) == null) return;
        scoreService.updateScore(roomId, userId.toString(), score);
    }

    /**
     * WebSocket 세션 disconnect 처리.
     * broadcaster의 participants에서 제거하여 0명이면 즉시 end 트리거 → 마지막 게임 timeout 대기 회피.
     */
    public void handleDisconnect(String sessionId) {
        SpellCastingSessionRegistry.SessionBinding binding = sessionRegistry.remove(sessionId);
        if (binding == null) return;

        if (sessionRegistry.hasActiveSession(binding.roomId(), binding.userId())) {
            return;  // 멀티 탭
        }

        String roomId = binding.roomId();
        if (sessions.get(roomId) == null) return;  // 이미 종료

        boolean nowEmpty = broadcaster.removeParticipantAndCheckEmpty(roomId, binding.userId().toString());
        if (nowEmpty) {
            // 마지막 1명까지 disconnect → 즉시 종료
            Room room = roomRepository.findById(roomId)
                    .orElseThrow(() -> new BusinessException(RoomErrorType.ROOM_NOT_FOUND));
            end(room);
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
     * 라운드 종료 처리. 정상 타임아웃과 명시 호출 모두 멱등 보장.
     */
    private void terminate(Room room) {
        String roomId = room.roomId();
        SessionContext ctx = sessions.remove(roomId);
        if (ctx == null) {
            log.debug("SpellCasting terminate 중복 호출 room={}", roomId);
            return;
        }

        roomScheduler.cancelScheduledTask(roomId);

        Set<TypedTuple<String>> raw = scoreService.getAllRankings(roomId);
        if (raw == null) raw = Set.of();

        Set<String> uids = new HashSet<>();
        raw.forEach(t -> uids.add(t.getValue()));
        Map<String, String> nicknames = scoreService.getNicknames(roomId, uids);

        List<SpellCastingEndResponse.RankEntry> entries = computeRankings(raw, nicknames);

        // 누적 점수: raw score 무시 — RankBasedScoreCalculator.convert(rank, n).
        // n은 라이브 룸 참가자 수 (다른 게임 핸들러와 일관) — 1등이 n점, n등이 1점.
        // 1224 ranking은 computeRankings에서 계산된 entries.rank()를 그대로 활용.
        int n = roomParticipantRepository.findAll(room.roomId()).size();
        for (SpellCastingEndResponse.RankEntry e : entries) {
            try {
                Long userId = Long.parseLong(e.userId());
                totalScoreRepository.save(roomId, userId, RankBasedScoreCalculator.convert(e.rank(), n));
            } catch (NumberFormatException ignored) {
                // 방어적
            }
        }

        SpellCastingEndResponse payload = new SpellCastingEndResponse(entries, System.currentTimeMillis());
        roomPublisher.publish(RoomPublishTask.of(
                DestType.BROADCAST,
                RoomEventType.SPELL_CASTING_END,
                roomId,
                null,
                payload
        ));

        broadcaster.unregisterSession(roomId);
        scoreService.cleanup(roomId);

        log.info("SpellCasting 종료 room={} winner={}",
                roomId,
                entries.isEmpty() ? "없음"
                        : entries.get(0).nickname() + "(" + entries.get(0).score() + "점)");

        // 게임 자체 결과 카드(RoundResultBoard)를 7초 보여준 뒤 누적 점수 화면(GAME_INTERMEDIATE_RANK)으로 진행.
        // BULLET/WORD/HEXAGON 등과 동일 패턴 — FE의 FinalResultBoard 7초 hold와 정확히 매칭.
        roomScheduler.scheduleTask(
                roomId,
                FINAL_RESULT_HOLD_SECONDS,
                () -> eventPublisher.publishEvent(new GameEndedEvent(roomId))
        );
    }

    /**
     * 공동 순위 계산: 점수 동일 → 같은 순위, 다음은 건너뛰기.
     */
    private List<SpellCastingEndResponse.RankEntry> computeRankings(
            Set<TypedTuple<String>> raw,
            Map<String, String> nicknames
    ) {
        if (raw.isEmpty()) return List.of();

        List<SpellCastingEndResponse.RankEntry> entries = new ArrayList<>(raw.size());
        int currentRank = 1;
        Double prevScore = null;
        int sameScoreCount = 0;

        for (TypedTuple<String> t : raw) {
            double score = t.getScore() == null ? 0 : t.getScore();
            if (prevScore != null && Double.compare(prevScore, score) == 0) {
                sameScoreCount++;
            } else {
                currentRank += sameScoreCount;
                sameScoreCount = 1;
            }
            String uid = t.getValue();
            int intScore = (int) score;
            entries.add(new SpellCastingEndResponse.RankEntry(
                    uid,
                    nicknames.getOrDefault(uid, "익명"),
                    intScore,
                    currentRank,
                    intScore + "점 (마법 영창)"
            ));
            prevScore = score;
        }
        return entries;
    }
}
