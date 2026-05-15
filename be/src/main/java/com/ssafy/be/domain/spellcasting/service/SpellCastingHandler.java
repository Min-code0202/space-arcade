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
import com.ssafy.be.domain.spellcasting.model.SpellCastingMatch;
import com.ssafy.be.domain.spellcasting.repository.SpellCastingMatchRepository;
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
import java.util.Optional;
import java.util.Set;
import java.util.concurrent.ThreadLocalRandom;

/**
 * SPELL_CASTING (마법 영창) 라운드 라이프사이클 (GameHandler 구현).
 *
 * [멀티 인스턴스 대응 — Redis 기반]
 *   Match 상태는 Redis(SpellCastingMatchRepository). 이전 in-memory ConcurrentMap을 대체 —
 *   start()가 한 BE에서만 실행돼도 모든 BE가 match를 읽을 수 있어 JOIN/PROGRESS가 정상 등록됨.
 *
 * [멱등 종료]
 *   match.finalized 플래그 — read-check-write race window 허용. 두 BE에서 동시 호출돼도
 *   broadcast는 거의 동일 결과 (Redis ZSET 기준 동일 ranking).
 */
@Slf4j
@Service
@RequiredArgsConstructor
@SuppressWarnings("unchecked") // RoomPublishTask.of()가 raw type 반환 (framework)
public class SpellCastingHandler implements GameHandler {

    /** 라운드 길이(초) — FE constants.ts의 ROUND_DURATION_SEC와 맞춤. */
    private static final int DURATION_SEC = 60;

    /** FE 카운트다운(3-2-1) 시간(초). */
    private static final int COUNTDOWN_SEC = 3;

    /** 콤보 배율 캡 — FE의 COMBO_CAP과 맞춤. */
    private static final int COMBO_CAP = 5;

    /** 시퀀스 길이 곡선 파라미터 — FE constants.ts와 맞춤. */
    private static final int SEQUENCE_LENGTH_BASE = 5;
    private static final int SEQUENCE_LENGTH_MAX = 12;
    private static final int SEQUENCE_LENGTH_STEP_DIVISOR = 2;

    /** 게임 종료 후 자체 RoundResultBoard 노출 시간(초). */
    private static final int FINAL_RESULT_HOLD_SECONDS = 7;

    private final SpellCastingMatchRepository matchRepository;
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

    @Override
    public GameType getType() {
        return GameType.SPELL_CASTING;
    }

    @Override
    public void init(Room room) {
        matchRepository.delete(room.roomId());
        scoreService.cleanup(room.roomId());
    }

    @Override
    public void start(Room room, long scheduledStartAt) {
        long seed = ThreadLocalRandom.current().nextLong();
        long serverNowMs = System.currentTimeMillis();

        matchRepository.save(SpellCastingMatch.create(room.roomId(), seed, scheduledStartAt));
        broadcaster.registerSession(room.roomId());

        // 강제 종료 스케줄: scheduledStartAt 도달까지의 잔여 시간 + FE 카운트다운(3s) + 라운드(60s)
        // + 1s grace. grace는 FE가 라운드 종료 직전에 보낸 마지막 progress(in-flight)가 BE에 도달해
        // ZSET 업데이트될 시간을 확보. 이 1초 동안 match.finalized=false이라 onProgress 허용 →
        // 마지막 시퀀스 완성 점수가 최종 ranking에 정확히 반영됨.
        long remainingUntilStartMs = Math.max(0L, scheduledStartAt - serverNowMs);
        int forceEndDelaySec = (int) Math.ceil(remainingUntilStartMs / 1000.0)
                + COUNTDOWN_SEC
                + DURATION_SEC
                + 1;
        roomScheduler.scheduleTask(room.roomId(), forceEndDelaySec, () -> end(room));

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
     * 클라가 SPELL_CASTING_JOIN 송신 시 호출. 점수 등록(ZSET/HASH).
     * Match가 Redis에 있어 cross-server로 어느 BE에 붙어도 정상 등록.
     */
    public void onJoin(String roomId, Long userId) {
        bindCurrentSession(roomId, userId);

        Optional<SpellCastingMatch> match = matchRepository.findByRoomId(roomId);
        if (match.isEmpty() || match.get().finalized()) {
            log.debug("SpellCasting JOIN 무시(match 없음 또는 종료) room={} user={}", roomId, userId);
            return;
        }

        String userIdStr = userId.toString();
        String nickname = guestRepository.findById(userId).map(Guest::nickname).orElse("?");

        scoreService.registerPlayer(roomId, userIdStr, nickname);
        broadcaster.addParticipant(roomId, userIdStr);
    }

    /**
     * GameHandler.handleResync 구현 — ROOM_RESYNC 흐름에서 호출됨.
     * 활성 match가 있으면 PRIVATE SPELL_CASTING_START 재발행 + 재참가 처리.
     */
    @Override
    public boolean handleResync(String roomId, Long userId) {
        bindCurrentSession(roomId, userId);

        Optional<SpellCastingMatch> maybeMatch = matchRepository.findByRoomId(roomId);
        if (maybeMatch.isEmpty() || maybeMatch.get().finalized()) return false;
        SpellCastingMatch match = maybeMatch.get();

        // 점수 등록은 멱등 — 재진입이라도 안전
        String userIdStr = userId.toString();
        String nickname = guestRepository.findById(userId).map(Guest::nickname).orElse("?");
        scoreService.registerPlayer(roomId, userIdStr, nickname);
        broadcaster.addParticipant(roomId, userIdStr);

        SpellCastingStartResponse payload = new SpellCastingStartResponse(
                roomId,
                System.currentTimeMillis(),
                match.scheduledStartAt(),
                DURATION_SEC,
                match.seed(),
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
        Optional<SpellCastingMatch> match = matchRepository.findByRoomId(roomId);
        if (match.isEmpty() || match.get().finalized()) return;
        scoreService.updateScore(roomId, userId.toString(), score);
    }

    /**
     * WebSocket 세션 disconnect 처리.
     * 마지막 1명까지 disconnect → 즉시 종료 (timeout 대기 회피).
     */
    public void handleDisconnect(String sessionId) {
        SpellCastingSessionRegistry.SessionBinding binding = sessionRegistry.remove(sessionId);
        if (binding == null) return;

        if (sessionRegistry.hasActiveSession(binding.roomId(), binding.userId())) {
            return;  // 멀티 탭
        }

        String roomId = binding.roomId();
        Optional<SpellCastingMatch> match = matchRepository.findByRoomId(roomId);
        if (match.isEmpty() || match.get().finalized()) return;

        boolean nowEmpty = broadcaster.removeParticipantAndCheckEmpty(roomId, binding.userId().toString());
        if (nowEmpty) {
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
     * 라운드 종료 처리. 정상 타임아웃과 명시 호출 모두 멱등.
     * Redis match.finalized 플래그로 multi-instance 중복 차단.
     */
    private void terminate(Room room) {
        String roomId = room.roomId();
        Optional<SpellCastingMatch> maybeMatch = matchRepository.findByRoomId(roomId);
        if (maybeMatch.isEmpty()) {
            log.debug("SpellCasting terminate skip (match 없음) room={}", roomId);
            return;
        }
        SpellCastingMatch match = maybeMatch.get();
        if (match.finalized()) {
            log.debug("SpellCasting terminate 중복 호출(이미 finalized) room={}", roomId);
            return;
        }
        matchRepository.save(match.markFinalized());

        roomScheduler.cancelScheduledTask(roomId);

        Set<TypedTuple<String>> raw = scoreService.getAllRankings(roomId);
        if (raw == null) raw = Set.of();

        Set<String> uids = new HashSet<>();
        raw.forEach(t -> uids.add(t.getValue()));
        Map<String, String> nicknames = scoreService.getNicknames(roomId, uids);

        List<SpellCastingEndResponse.RankEntry> entries = computeRankings(raw, nicknames);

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

        // 1.5초 scheduler tick과 terminate 사이 gap에 점수 변동이 있었으면 누락 가능 → 강제 1회 broadcast.
        broadcaster.broadcastSessionOnce(roomId);

        broadcaster.unregisterSession(roomId);
        scoreService.cleanup(roomId);

        log.info("SpellCasting 종료 room={} winner={}",
                roomId,
                entries.isEmpty() ? "없음"
                        : entries.get(0).nickname() + "(" + entries.get(0).score() + "점)");

        // 7초 후 GameEndedEvent + match 삭제
        roomScheduler.scheduleTask(
                roomId,
                FINAL_RESULT_HOLD_SECONDS,
                () -> {
                    matchRepository.delete(roomId);
                    eventPublisher.publishEvent(new GameEndedEvent(roomId));
                }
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
