package com.ssafy.be.domain.drawing.service;

import com.ssafy.be.domain.drawing.dto.request.DrawingSubmitRequest;
import com.ssafy.be.domain.drawing.dto.response.DrawingEndBroadcast;
import com.ssafy.be.domain.drawing.dto.response.DrawingRoundCloseBroadcast;
import com.ssafy.be.domain.drawing.dto.response.DrawingRoundRankBroadcast;
import com.ssafy.be.domain.drawing.dto.response.DrawingRoundRankEntry;
import com.ssafy.be.domain.drawing.dto.response.DrawingStartResponse;
import com.ssafy.be.domain.drawing.dto.response.DrawingSubmitResponse;
import com.ssafy.be.domain.drawing.exception.DrawingErrorType;
import com.ssafy.be.domain.drawing.model.DrawingRound;
import com.ssafy.be.domain.drawing.model.DrawingSubmission;
import com.ssafy.be.domain.drawing.repository.DrawingRoundRepository;
import com.ssafy.be.domain.drawing.repository.DrawingSubmissionRepository;
import com.ssafy.be.domain.drawing.repository.DrawingSubmittedRepository;
import com.ssafy.be.domain.drawing.support.DrawingPromptBank;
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
import com.ssafy.be.global.exception.BusinessException;
import com.ssafy.be.global.websocket.dto.RoomPublishTask;
import com.ssafy.be.global.websocket.publisher.RoomPublisher;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.context.ApplicationEventPublisher;
import org.springframework.messaging.simp.SimpAttributesContextHolder;
import org.springframework.stereotype.Service;

import java.time.Instant;
import java.time.LocalDateTime;
import java.time.ZoneId;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.concurrent.ConcurrentHashMap;
import java.util.concurrent.Executors;
import java.util.concurrent.ScheduledExecutorService;
import java.util.concurrent.ScheduledFuture;
import java.util.concurrent.TimeUnit;
import java.util.stream.IntStream;

import static com.ssafy.be.global.websocket.publisher.type.DestType.BROADCAST;
import static com.ssafy.be.global.websocket.publisher.type.DestType.PRIVATE;
import static com.ssafy.be.global.websocket.publisher.type.RoomEventType.DRAWING_END;
import static com.ssafy.be.global.websocket.publisher.type.RoomEventType.DRAWING_ROUND_CLOSE;
import static com.ssafy.be.global.websocket.publisher.type.RoomEventType.DRAWING_ROUND_RANK;
import static com.ssafy.be.global.websocket.publisher.type.RoomEventType.DRAWING_START;

/**
 * Draw-AI 게임의 라운드 진행 주체.
 *
 * 흐름 (라운드별):
 *   1) DRAWING_START broadcast — scheduledStartAt + GO_SEQUENCE_SECONDS 후 그리기 시작
 *   2) playEndsAtEpochMs 도달 → DRAWING_ROUND_CLOSE broadcast (클라 즉시 SUBMIT)
 *   3) ROUND_END_SUBMIT_GRACE_MS 대기 → endRound() → DRAWING_ROUND_RANK broadcast
 *   4) 마지막 라운드면 → DRAWING_END broadcast + 누적 점수를 rank-inverse 환산해 RoomTotalScoreRepository 저장
 *      + GameEndedEvent 발행 (셸이 GAME_INTERMEDIATE_RANK 처리)
 *   5) 아니면 ROUND_INTERVAL_SECONDS 후 다음 runRound
 *
 * 점수 정책: 클라가 보낸 TF.js 추론 점수(0~100)를 BE는 그대로 저장.
 *           BE는 점수 계산 책임 없음 — 정렬과 누적 합산에만 사용.
 */
@Slf4j
@Service
@RequiredArgsConstructor
public class DrawingHandler implements GameHandler {
    private static final int TOTAL_ROUNDS = 5;
    private static final int ROUND_TIME_LIMIT_SECONDS = 12;
    /**
     * scheduledStartAt 부터 실제 그리기 시작까지 카운트다운(인트로).
     * FE는 첫 진입 시 TutorialView를 mount 후 7초 동안 노출 — 그동안 TF.js 모델 다운로드가
     * 백그라운드로 진행되어 사용자에게 로딩 렉을 감춤. BE buffer가 7초보다 짧으면
     * 첫 라운드 그리기 시간이 줄어들 수 있으므로 FE 튜토리얼 길이와 일치시킴.
     */
    private static final int GO_SEQUENCE_SECONDS = 7;
    /** 라운드 종료 broadcast → 다음 라운드 START broadcast 까지 간격(결과 화면 노출). */
    private static final int ROUND_INTERVAL_SECONDS = 5;
    /** 라운드 종료 broadcast 시점부터 다음 라운드 GO 카운트다운까지의 추가 sync 시간. */
    private static final int ROUND_PRE_SYNC_SECONDS = 4;
    /** 플레이 종료 직후 STOMP 제출이 도착하기 전에 RANK가 나가면 전원 0이 되는 레이스 완화(ms). */
    private static final int ROUND_END_SUBMIT_GRACE_MS = 2_000;
    /**
     * 마지막 라운드 후 GameEndedEvent까지의 dwell(초).
     *
     * 타임라인:
     *   T+0   DRAWING_END broadcast
     *   T+0~5 FE round-result phase (마지막 라운드 카드, useDrawingGame.ROUND_RESULT_HOLD_MS=5s)
     *   T+5   FE final phase → FinalView 표시 (등급 호칭 + 라운드 카드 + 색종이)
     *   T+12  GameEndedEvent 발행 → 셸 GAME_INTERMEDIATE_RANK → between-games로 전환
     *
     * → FinalView 순수 노출 시간 = 12 - 5 = 7초.
     * (BUBBLE_BOOM/CARROT 등 단일 라운드 게임은 round-result 단계가 없어 7s만으로도 OK)
     */
    private static final int FINAL_RESULT_HOLD_SECONDS = 12;

    /** RoomScheduler는 초 단위만 — 라운드 종료 시각은 ms 정확도로 별도 풀 사용 */
    private static final ScheduledExecutorService DRAWING_ROUND_END_TIMER = Executors.newScheduledThreadPool(
            2,
            r -> {
                Thread t = new Thread(r, "drawing-round-end");
                t.setDaemon(true);
                return t;
            }
    );

    private final ConcurrentHashMap<String, ScheduledFuture<?>> roundEndByRoom = new ConcurrentHashMap<>();

    private final DrawingRoundRepository roundRepository;
    private final DrawingSubmittedRepository submittedRepository;
    private final DrawingSubmissionRepository submissionRepository;
    private final DrawingSessionRegistry sessionRegistry;
    private final GuestRepository guestRepository;
    private final RoomParticipantRepository roomParticipantRepository;
    private final RoomTotalScoreRepository roomTotalScoreRepository;
    private final RoomScheduler roomScheduler;
    private final RoomPublisher roomPublisher;
    private final ApplicationEventPublisher eventPublisher;

    @Override
    public GameType getType() {
        return GameType.DRAWING;
    }

    @Override
    public void init(Room room) {
        // 라운드 추첨은 첫 runRound 진입 시 1회 (5개 distinct random) — Redis에 allTargets로 저장.
    }

    @Override
    public void start(Room room, long scheduledStartAt) {
        List<String> allTargets = DrawingPromptBank.pickDistinctRandom(TOTAL_ROUNDS);
        runRound(room, 1, scheduledStartAt, allTargets);
    }

    @Override
    public void end(Room room) {
        String roomId = room.roomId();
        cancelRoundEnd(roomId);

        roundRepository.delete(roomId);
        IntStream.rangeClosed(1, TOTAL_ROUNDS).forEach(rn -> {
            submittedRepository.delete(roomId, rn);
            submissionRepository.delete(roomId, rn);
        });

        // 게임 자체 최종 결과(FinalView)를 FINAL_RESULT_HOLD_SECONDS 동안 보여준 뒤
        // 셸의 누적 점수 화면(GAME_INTERMEDIATE_RANK)으로 진행.
        // 즉시 GameEndedEvent를 발행하면 셸이 between-games로 즉시 전환되어 FinalView가 안 보임.
        // BUBBLE_BOOM/CARROT/BLOSSOM/BULLET과 동일 패턴.
        roomScheduler.scheduleTask(
                roomId,
                FINAL_RESULT_HOLD_SECONDS,
                () -> eventPublisher.publishEvent(new GameEndedEvent(roomId))
        );
    }

    @SuppressWarnings("unchecked") // RoomPublishTask.of() raw type (framework)
    private void runRound(Room room, int roundNumber, long scheduledStartAt, List<String> allTargets) {
        String roomId = room.roomId();
        String target = allTargets.get(roundNumber - 1);

        long nowEpochMs = System.currentTimeMillis();
        long playStartsAtEpochMs = scheduledStartAt + GO_SEQUENCE_SECONDS * 1000L;
        long playEndsAtEpochMs = playStartsAtEpochMs + (long) ROUND_TIME_LIMIT_SECONDS * 1000L;

        LocalDateTime playableAt = Instant.ofEpochMilli(playStartsAtEpochMs)
                .atZone(ZoneId.systemDefault())
                .toLocalDateTime();
        DrawingRound round = DrawingRound.of(
                roundNumber, TOTAL_ROUNDS, target, allTargets, ROUND_TIME_LIMIT_SECONDS, playableAt
        );
        roundRepository.save(roomId, round);

        DrawingStartResponse response = DrawingStartResponse.of(
                roomId,
                nowEpochMs,
                scheduledStartAt,
                playStartsAtEpochMs,
                playEndsAtEpochMs,
                ROUND_TIME_LIMIT_SECONDS,
                roundNumber,
                TOTAL_ROUNDS,
                target
        );
        roomPublisher.publish(RoomPublishTask.of(BROADCAST, DRAWING_START, roomId, null, response));

        // 1) playEndsAt에 맞춰 DRAWING_ROUND_CLOSE broadcast → 클라가 즉시 SUBMIT
        // 2) ROUND_END_SUBMIT_GRACE_MS 대기 후 endRound() → DRAWING_ROUND_RANK broadcast
        long delayUntilPlayEndMs = Math.max(0L, playEndsAtEpochMs - System.currentTimeMillis());
        scheduleRoundEnd(roomId, delayUntilPlayEndMs, () -> {
            DrawingRoundCloseBroadcast closePayload =
                    DrawingRoundCloseBroadcast.of(roundNumber, playEndsAtEpochMs);
            roomPublisher.publish(
                    RoomPublishTask.of(BROADCAST, DRAWING_ROUND_CLOSE, roomId, null, closePayload));
            scheduleRoundEnd(roomId, ROUND_END_SUBMIT_GRACE_MS, () -> endRound(room, roundNumber, allTargets));
        });
    }

    private void scheduleRoundEnd(String roomId, long delayMs, Runnable task) {
        ScheduledFuture<?> prev = roundEndByRoom.remove(roomId);
        if (prev != null && !prev.isDone()) {
            prev.cancel(false);
        }
        ScheduledFuture<?> fut = DRAWING_ROUND_END_TIMER.schedule(
                () -> {
                    roundEndByRoom.remove(roomId);
                    task.run();
                },
                Math.max(0L, delayMs),
                TimeUnit.MILLISECONDS
        );
        roundEndByRoom.put(roomId, fut);
    }

    private void cancelRoundEnd(String roomId) {
        ScheduledFuture<?> f = roundEndByRoom.remove(roomId);
        if (f != null && !f.isDone()) {
            f.cancel(false);
        }
    }

    @SuppressWarnings("unchecked")
    private void endRound(Room room, int roundNumber, List<String> allTargets) {
        String roomId = room.roomId();

        // 라운드 점수 + 1~roundNumber 누적 합산 + 1224 ranking
        List<DrawingRoundRankEntry> leaderboard = buildRoundRankLeaderboard(roomId, roundNumber);

        DrawingRoundRankBroadcast payload = DrawingRoundRankBroadcast.of(roundNumber, leaderboard);
        roomPublisher.publish(RoomPublishTask.of(BROADCAST, DRAWING_ROUND_RANK, roomId, null, payload));

        if (roundNumber < TOTAL_ROUNDS) {
            // 다음 라운드 — ROUND_INTERVAL_SECONDS 후 START broadcast
            // 그 START의 scheduledStartAt = now + (INTERVAL + PRE_SYNC) * 1000
            // → INTERVAL 초 후 broadcast하지만 그 안에서도 GO_SEQUENCE_SECONDS 더 카운트다운
            long nextScheduledStartAt = System.currentTimeMillis()
                    + (ROUND_INTERVAL_SECONDS + ROUND_PRE_SYNC_SECONDS) * 1000L;
            roomScheduler.scheduleTask(
                    roomId,
                    ROUND_INTERVAL_SECONDS,
                    () -> runRound(room, roundNumber + 1, nextScheduledStartAt, allTargets)
            );
            return;
        }

        // 마지막 라운드 — DRAWING_END broadcast + 누적 점수 rank-inverse 환산해 RoomTotalScoreRepository 누적
        DrawingEndBroadcast endPayload = DrawingEndBroadcast.of(leaderboard);
        roomPublisher.publish(RoomPublishTask.of(BROADCAST, DRAWING_END, roomId, null, endPayload));

        increaseTotalScoreCombinedRounds(roomId);
        end(room);
    }

    /**
     * 라운드 종료 시 broadcast용 누적 랭킹.
     * 방 참가자 전원 + 1~roundNumber 합산 점수 → totalScore 내림차순 → 1224 rank.
     * 미제출자는 0점으로 포함.
     */
    private List<DrawingRoundRankEntry> buildRoundRankLeaderboard(String roomId, int roundNumber) {
        List<Participant> participants = roomParticipantRepository.findAll(roomId);
        if (participants.isEmpty()) {
            return List.of();
        }

        // user별 (roundScore, totalScore) 집계
        Map<Long, Integer> roundScoreByUser = new HashMap<>();
        for (DrawingSubmission s : submissionRepository.findAll(roomId, roundNumber)) {
            roundScoreByUser.put(s.userId(), s.score());
        }
        Map<Long, Integer> totalScoreByUser = new HashMap<>();
        for (int rn = 1; rn <= roundNumber; rn++) {
            for (DrawingSubmission s : submissionRepository.findAll(roomId, rn)) {
                totalScoreByUser.merge(s.userId(), s.score(), Integer::sum);
            }
        }

        // 행 빌드 + 정렬
        List<Row> rows = new ArrayList<>(participants.size());
        for (Participant p : participants) {
            int total = totalScoreByUser.getOrDefault(p.userId(), 0);
            int round = roundScoreByUser.getOrDefault(p.userId(), 0);
            rows.add(new Row(p.userId(), round, total));
        }
        rows.sort(Comparator.comparingInt(Row::totalScore).reversed().thenComparingLong(Row::userId));

        // 1224 rank
        int n = rows.size();
        return RankBasedScoreCalculator.compute(rows, r -> (double) r.totalScore(), n)
                .stream()
                .map(r -> {
                    Row row = r.entry();
                    String nickname = guestRepository.findById(row.userId())
                            .map(Guest::nickname)
                            .orElse(null);
                    return DrawingRoundRankEntry.of(nickname, r.rank(), row.roundScore(), row.totalScore());
                })
                .toList();
    }

    /**
     * 5라운드 누적 raw 점수를 1224 rank 환산해 RoomTotalScoreRepository 저장 (셸 일관성).
     * BUBBLE_BOOM/MZ_TYPING 등 다른 게임과 동일한 단위로 합산되도록.
     */
    private void increaseTotalScoreCombinedRounds(String roomId) {
        List<Participant> participants = roomParticipantRepository.findAll(roomId);
        if (participants.isEmpty()) {
            return;
        }
        int n = participants.size();

        Map<Long, Integer> sumByUser = new HashMap<>();
        for (int rn = 1; rn <= TOTAL_ROUNDS; rn++) {
            for (DrawingSubmission s : submissionRepository.findAll(roomId, rn)) {
                sumByUser.merge(s.userId(), s.score(), Integer::sum);
            }
        }
        // DrawingSubmission.of는 per-round 0~100 cap이라 5라운드 합산(0~500)에 쓰면
        // 100 넘는 사람이 전부 동률 처리됨 → 평등하게 rank 1로 묶여 잘못된 점수 분배.
        // buildRoundRankLeaderboard와 동일하게 cap 없는 Row record 사용.
        List<Row> sorted = new ArrayList<>(participants.size());
        for (Participant p : participants) {
            int sum = sumByUser.getOrDefault(p.userId(), 0);
            sorted.add(new Row(p.userId(), 0, sum));
        }
        sorted.sort(Comparator.comparingInt(Row::totalScore).reversed()
                .thenComparingLong(Row::userId));

        RankBasedScoreCalculator.compute(sorted, r -> (double) r.totalScore(), n)
                .forEach(r -> roomTotalScoreRepository.save(roomId, r.entry().userId(), r.rankBasedScore()));
    }

    /** 클라가 보낸 점수 저장. */
    @SuppressWarnings("unchecked")
    public void submitDrawing(DrawingSubmitRequest request, String roomId, Long userId) {
        DrawingRound round = roundRepository.findById(roomId)
                .orElseThrow(() -> new BusinessException(DrawingErrorType.ROUND_NOT_FOUND));

        bindCurrentSession(roomId, userId);

        int currentRn = round.roundNumber();
        Integer reqRn = request.roundNumber();
        int targetRound;
        if (reqRn == null) {
            targetRound = currentRn;
        } else {
            if (reqRn < 1 || reqRn > TOTAL_ROUNDS) {
                throw new BusinessException(DrawingErrorType.ROUND_NOT_FOUND);
            }
            if (reqRn > currentRn) {
                throw new BusinessException(DrawingErrorType.ROUND_NOT_FOUND);
            }
            targetRound = reqRn;
        }

        if (submissionRepository.existsForUser(roomId, targetRound, userId)) {
            throw new BusinessException(DrawingErrorType.ALREADY_SUBMITTED);
        }

        int score = Math.max(0, Math.min(100, request.score()));
        DrawingSubmission submission = DrawingSubmission.of(userId, score);
        submittedRepository.save(roomId, targetRound, userId);
        submissionRepository.save(roomId, targetRound, submission);

        DrawingSubmitResponse response = DrawingSubmitResponse.of(targetRound, score);
        // DRAWING_SUBMIT을 PRIVATE 응답 이벤트 타입으로 재사용 — 클라가 자기 제출 확인용으로 받음.
        roomPublisher.publish(RoomPublishTask.of(
                PRIVATE,
                com.ssafy.be.global.websocket.publisher.type.RoomEventType.DRAWING_SUBMIT,
                roomId, userId, response));
    }

    /**
     * ROOM_RESYNC에서 호출 — 진행 중인 라운드가 있으면 PRIVATE DRAWING_START 재발행.
     * startedAt(=playStartsAt)으로부터 epoch 역산.
     */
    @SuppressWarnings("unchecked")
    @Override
    public boolean handleResync(String roomId, Long userId) {
        DrawingRound round = roundRepository.findById(roomId).orElse(null);
        if (round == null) return false;

        long playStartsAtEpochMs = round.startedAt()
                .atZone(ZoneId.systemDefault()).toInstant().toEpochMilli();
        long scheduledStartAt = playStartsAtEpochMs - GO_SEQUENCE_SECONDS * 1000L;
        long playEndsAtEpochMs = playStartsAtEpochMs + (long) round.timeLimitSec() * 1000L;

        DrawingStartResponse response = DrawingStartResponse.of(
                roomId,
                System.currentTimeMillis(),
                scheduledStartAt,
                playStartsAtEpochMs,
                playEndsAtEpochMs,
                round.timeLimitSec(),
                round.roundNumber(),
                round.totalRounds(),
                round.target()
        );
        roomPublisher.publish(RoomPublishTask.of(PRIVATE, DRAWING_START, roomId, userId, response));
        return true;
    }

    /**
     * Disconnect 시 sessionRegistry만 정리. submitted 마킹 X — 잠깐 끊긴 사이 SUBMIT 막힘 방지.
     * 미제출자는 라운드 종료 시점에 자동 0점 처리됨 (buildRoundRankLeaderboard).
     */
    public void handleDisconnect(String sessionId) {
        DrawingSessionRegistry.SessionBinding binding = sessionRegistry.remove(sessionId);
        if (binding == null) return;
        // 다른 활성 세션 있으면 (멀티탭) 무시
        if (sessionRegistry.hasActiveSession(binding.roomId(), binding.userId())) {
            return;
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

    /** RankBasedScoreCalculator.compute 입력용 임시 행. */
    private record Row(long userId, int roundScore, int totalScore) {
    }
}
