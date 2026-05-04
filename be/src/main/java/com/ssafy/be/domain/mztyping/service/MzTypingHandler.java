package com.ssafy.be.domain.mztyping.service;

import com.ssafy.be.domain.game.entity.type.GameType;
import com.ssafy.be.domain.game.event.GameEndedEvent;
import com.ssafy.be.domain.game.service.GameHandler;
import com.ssafy.be.domain.mztyping.dto.request.TypingSubmitRequest;
import com.ssafy.be.domain.mztyping.dto.request.WordResult;
import com.ssafy.be.domain.mztyping.dto.response.TypingEndBroadcast;
import com.ssafy.be.domain.mztyping.dto.response.TypingEndResponse;
import com.ssafy.be.domain.mztyping.dto.response.TypingStartResponse;
import com.ssafy.be.domain.mztyping.dto.response.TypingSubmitResponse;
import com.ssafy.be.domain.mztyping.exception.MZTypingErrorType;
import com.ssafy.be.domain.mztyping.model.Round;
import com.ssafy.be.domain.mztyping.model.Submission;
import com.ssafy.be.domain.mztyping.repository.MZTypingRoundRepository;
import com.ssafy.be.domain.mztyping.repository.MZTypingSubmissionRepository;
import com.ssafy.be.domain.mztyping.repository.MZTypingSubmittedRepository;
import com.ssafy.be.domain.mztyping.support.MzTypingWordBank;
import com.ssafy.be.domain.room.dto.response.RoomTotalScoreResponse;
import com.ssafy.be.domain.room.model.Participant;
import com.ssafy.be.domain.room.model.Room;
import com.ssafy.be.domain.room.model.TotalScore;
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
import java.time.temporal.ChronoUnit;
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
import static com.ssafy.be.global.websocket.publisher.type.RoomEventType.TYPING_END;
import static com.ssafy.be.global.websocket.publisher.type.RoomEventType.TYPING_ROOM_CUMULATIVE;
import static com.ssafy.be.global.websocket.publisher.type.RoomEventType.TYPING_RESULT;
import static com.ssafy.be.global.websocket.publisher.type.RoomEventType.TYPING_START;

@Slf4j
@Service
@RequiredArgsConstructor
public class MzTypingHandler implements GameHandler {
    private static final int TOTAL_ROUNDS = 2;
    private static final int ROUND_TIME_LIMIT_SECONDS = 30;
    private static final int ROUND_PRE_SYNC_SECONDS = 7;
    private static final int GO_SEQUENCE_SECONDS = 4;
    private static final int ROUND_INTERVAL_SECONDS = 7;
    private static final int WORDS_PER_ROUND = 50;
    private static final int MAX_SUBMISSION_SCORE = 1_000_000;
    /** 플레이 종료 직후 STOMP 제출이 도착하기 전에 TYPING_END가 나가면 리더보드가 전원 0이 되는 레이스 완화(ms). */
    private static final int ROUND_END_SUBMIT_GRACE_MS = 2_000;

    /** RoomScheduler는 초 단위만 지원 — 라운드 종료 시각은 ms로 맞추기 위해 MZ 전용 */
    private static final ScheduledExecutorService MZ_ROUND_END_TIMER = Executors.newScheduledThreadPool(
            2,
            r -> {
                Thread t = new Thread(r, "mz-typing-round-end");
                t.setDaemon(true);
                return t;
            }
    );

    private final ConcurrentHashMap<String, ScheduledFuture<?>> mzRoundEndByRoom = new ConcurrentHashMap<>();

    private final MZTypingRoundRepository roundRepository;
    private final MZTypingSubmittedRepository submittedRepository;
    private final MZTypingSubmissionRepository submissionRepository;
    private final MzTypingSessionRegistry sessionRegistry;
    private final GuestRepository guestRepository;
    private final RoomParticipantRepository roomParticipantRepository;
    private final RoomTotalScoreRepository roomTotalScoreRepository;
    private final RoomScheduler roomScheduler;
    private final RoomPublisher roomPublisher;
    private final ApplicationEventPublisher eventPublisher;

    @Override
    public GameType getType() {
        return GameType.MZ_TYPING;
    }

    @Override
    public void init(Room room) {
        // 라운드 단어는 MzTypingWordBank에서 매 라운드 추첨
    }

    @Override
    public void start(Room room, long scheduledStartAt) {
        runRound(room, 1, scheduledStartAt);
    }

    @Override
    public void end(Room room) {
        String roomId = room.roomId();
        cancelMzRoundEnd(roomId);

        roundRepository.delete(roomId);

        IntStream.rangeClosed(1, TOTAL_ROUNDS).forEach(roundNumber -> {
            submittedRepository.delete(roomId, roundNumber);
            submissionRepository.delete(roomId, roundNumber);
        });

        eventPublisher.publishEvent(new GameEndedEvent(roomId));
    }

    private void runRound(Room room, int roundNumber, long scheduledStartAt) {
        String roomId = room.roomId();
        List<String> words = pickRandomWordContents();

        LocalDateTime now = LocalDateTime.now();
        long nowEpochMs = now.atZone(ZoneId.systemDefault()).toInstant().toEpochMilli();
        LocalDateTime playableAt = Instant.ofEpochMilli(scheduledStartAt + GO_SEQUENCE_SECONDS * 1000L)
                .atZone(ZoneId.systemDefault())
                .toLocalDateTime();
        Round round = Round.of(roundNumber, TOTAL_ROUNDS, words, ROUND_TIME_LIMIT_SECONDS, playableAt);
        roundRepository.save(roomId, round);

        long playStartsAtEpochMs = scheduledStartAt + GO_SEQUENCE_SECONDS * 1000L;
        long playEndsAtEpochMs = playStartsAtEpochMs + (long) ROUND_TIME_LIMIT_SECONDS * 1000L;

        TypingStartResponse response = TypingStartResponse.of(
                roomId,
                nowEpochMs,
                scheduledStartAt,
                playStartsAtEpochMs,
                playEndsAtEpochMs,
                round.timeLimitSec(),
                roundNumber,
                TOTAL_ROUNDS,
                round.words()
        );
        roomPublisher.publish(RoomPublishTask.of(BROADCAST, TYPING_START, roomId, null, response));

        // RoomScheduler는 초 단위만 지원해 endRound가 클라보다 일찍 도는 경우가 있어, 라운드 종료만 MZ 전용 ms 타이머로 예약.
        long delayUntilLeaderboardMs =
                Math.max(0L, playEndsAtEpochMs - System.currentTimeMillis()) + ROUND_END_SUBMIT_GRACE_MS;
        scheduleMzRoundEnd(roomId, delayUntilLeaderboardMs, () -> endRound(room, roundNumber));
    }

    private void scheduleMzRoundEnd(String roomId, long delayMs, Runnable task) {
        ScheduledFuture<?> prev = mzRoundEndByRoom.remove(roomId);
        if (prev != null && !prev.isDone()) {
            prev.cancel(false);
        }
        ScheduledFuture<?> fut = MZ_ROUND_END_TIMER.schedule(
                () -> {
                    mzRoundEndByRoom.remove(roomId);
                    task.run();
                },
                Math.max(0L, delayMs),
                TimeUnit.MILLISECONDS
        );
        mzRoundEndByRoom.put(roomId, fut);
    }

    private void cancelMzRoundEnd(String roomId) {
        ScheduledFuture<?> f = mzRoundEndByRoom.remove(roomId);
        if (f != null && !f.isDone()) {
            f.cancel(false);
        }
    }

    private List<String> pickRandomWordContents() {
        return MzTypingWordBank.pickDistinctRandom(WORDS_PER_ROUND);
    }

    private void endRound(Room room, int roundNumber) {
        String roomId = room.roomId();

        Round round = roundRepository.findById(roomId)
                .orElseThrow(() -> new BusinessException(MZTypingErrorType.ROUND_NOT_FOUND));

        // findTopN만 쓰면 미제출·Redis 미반영 시 빈 배열 → FE "집계 없음". 방 참가자 전원 0점 보충 후 라운드 순위.
        int targetCharCount = mzTargetCodePointCount(round.words());
        int totalWords = round.words().size();
        List<TypingEndResponse> leaderboard =
                buildRoundEndLeaderboard(roomId, roundNumber, targetCharCount, totalWords);

        TypingEndBroadcast payload = TypingEndBroadcast.of(roundNumber, targetCharCount, leaderboard);
        roomPublisher.publish(RoomPublishTask.of(BROADCAST, TYPING_END, roomId, null, payload));

        if (roundNumber < TOTAL_ROUNDS) {
            long nextScheduledStartAt = System.currentTimeMillis()
                    + (ROUND_INTERVAL_SECONDS + ROUND_PRE_SYNC_SECONDS) * 1000L;
            roomScheduler.scheduleTask(
                    roomId,
                    ROUND_INTERVAL_SECONDS,
                    () -> runRound(room, roundNumber + 1, nextScheduledStartAt)
            );
            return;
        }

        // 두 라운드 raw 점수 합산 → 방 전원 1224 순위 → (N − rank + 1)을 1회만 누적 (라운드별 이중 누적 방지).
        increaseTotalScoreCombinedRounds(roomId);
        publishRoomCumulativeRanking(roomId);
        end(room);
    }

    /**
     * TYPING_END 브로드캐스트용: 방 참가자 전원 + 해당 라운드 제출(없으면 0점)으로 1224 순위·표시용 rank.
     */
    private List<TypingEndResponse> buildRoundEndLeaderboard(
            String roomId,
            int roundNumber,
            int targetCharCount,
            int totalWords
    ) {
        List<Participant> participants = roomParticipantRepository.findAll(roomId);
        if (participants.isEmpty()) {
            return List.of();
        }
        int n = participants.size();
        Map<Long, Submission> byUserId = new HashMap<>();
        for (Submission s : submissionRepository.findAll(roomId, roundNumber)) {
            byUserId.put(s.userId(), s);
        }
        List<Submission> ranked = new ArrayList<>(n);
        for (Participant p : participants) {
            ranked.add(byUserId.getOrDefault(p.userId(), Submission.of(p.userId(), 0, 0, 0, 0, 0, 0)));
        }
        ranked.sort(Comparator.comparingInt(Submission::score)
                .reversed()
                .thenComparingLong(Submission::userId));

        return RankBasedScoreCalculator.compute(ranked, Submission::score, n).stream()
                .map(r -> {
                    Submission submission = r.entry();
                    String nickname = guestRepository.findById(submission.userId())
                            .map(Guest::nickname)
                            .orElse(null);
                    return TypingEndResponse.of(nickname, r.rank(), submission, targetCharCount, totalWords);
                })
                .toList();
    }

    /**
     * MZ 전 라운드 제출 점수를 사용자별로 합산한 뒤, 방 참가자 N 기준으로 한 번만 순위 환산해 Redis 누적.
     * (예: 10명이면 합산 1등에게 +10점, 꼴등 +1점 — 라운드마다 나누지 않음.)
     */
    private void increaseTotalScoreCombinedRounds(String roomId) {
        List<Participant> participants = roomParticipantRepository.findAll(roomId);
        if (participants.isEmpty()) {
            return;
        }
        int n = participants.size();
        Map<Long, Integer> sumScoreByUser = new HashMap<>();
        for (int rn = 1; rn <= TOTAL_ROUNDS; rn++) {
            for (Submission s : submissionRepository.findAll(roomId, rn)) {
                sumScoreByUser.merge(s.userId(), s.score(), Integer::sum);
            }
        }
        List<Submission> ranked = new ArrayList<>(participants.size());
        for (Participant p : participants) {
            int sum = sumScoreByUser.getOrDefault(p.userId(), 0);
            ranked.add(Submission.of(p.userId(), 0, 0, sum, 0, 0));
        }
        ranked.sort(Comparator.comparingInt(Submission::score)
                .reversed()
                .thenComparingLong(Submission::userId));

        RankBasedScoreCalculator.compute(ranked, Submission::score, n)
                .forEach(r -> roomTotalScoreRepository.save(roomId, r.entry().userId(), r.rankBasedScore()));
    }

    /** GameService.aggregateInterimResult 와 동일 스키마 — MZ 다라운드 중 누적만큼만 중간 전송. */
    private void publishRoomCumulativeRanking(String roomId) {
        List<TotalScore> ranked = roomTotalScoreRepository.findAllRanked(roomId);
        if (ranked.isEmpty()) {
            return;
        }
        List<RoomTotalScoreResponse> payload = IntStream.range(0, ranked.size())
                .mapToObj(i -> {
                    TotalScore ts = ranked.get(i);
                    String nickname = guestRepository.findById(ts.userId())
                            .map(Guest::nickname)
                            .orElse(null);
                    return RoomTotalScoreResponse.of(nickname, i + 1, ts.score());
                })
                .toList();
        roomPublisher.publish(RoomPublishTask.of(BROADCAST, TYPING_ROOM_CUMULATIVE, roomId, null, payload));
    }

    public void submitTyping(TypingSubmitRequest request, String roomId, Long userId) {
        Round round = roundRepository.findById(roomId)
                .orElseThrow(() -> new BusinessException(MZTypingErrorType.ROUND_NOT_FOUND));

        // sessionId binding — disconnect 시 해당 사용자 식별을 위해 메시지마다 멱등 등록
        bindCurrentSession(roomId, userId);

        // 이미 제출했는지 검증
        validateAlreadySubmitted(roomId, userId, round);

        LocalDateTime submittedAt = LocalDateTime.now();
        boolean withinLimit = round.isWithinTimeLimit(submittedAt);

        double accuracy = withinLimit ? clampAccuracy(request.accuracy()) : 0.0;
        long elapsedMs = withinLimit ? Math.max(0L, request.elapsedMs()) : ChronoUnit.MILLIS.between(round.startedAt(), submittedAt);
        int score = withinLimit ? clampScore(request.score()) : 0;
        int combo = withinLimit ? Math.max(0, request.combo()) : 0;

        int maxTarget = mzTargetCodePointCount(round.words());
        int correctChars = 0;
        int matchedWords = 0;
        if (withinLimit) {
            int fromResults = countCorrectCharsFromResults(request.results());
            int fromBody = Math.max(0, request.correctCharCount());
            // HUD(올바른 키 누적)과 단어별 스냅샷 집계 중 더 큰 값을 사용(클라·서버 규칙 정합).
            int raw = Math.max(fromResults, fromBody);
            // Round Redis에 words 미복원(maxTarget==0)이어도 집계 반영.
            correctChars = maxTarget > 0 ? Math.min(maxTarget, raw) : raw;

            int fromResWords = countFullyMatchedWords(request.results());
            int bodyWords = Math.max(0, request.matchedWordCount());
            matchedWords = Math.max(fromResWords, bodyWords);
            int wordCap = round.words().size();
            if (wordCap > 0) {
                matchedWords = Math.min(wordCap, matchedWords);
            }
        }

        Submission submission = Submission.of(userId, accuracy, elapsedMs, score, combo, correctChars, matchedWords);
        submittedRepository.save(roomId, round.roundNumber(), userId);
        submissionRepository.save(roomId, round.roundNumber(), submission);

        TypingSubmitResponse response = TypingSubmitResponse.of(round.roundNumber(), submission);
        roomPublisher.publish(RoomPublishTask.of(PRIVATE, TYPING_RESULT, roomId, userId, response));
    }

    private void validateAlreadySubmitted(String roomId, Long userId, Round round) {
        if (submittedRepository.existsBy(roomId, round.roundNumber(), userId)) {
            throw new BusinessException(MZTypingErrorType.ALREADY_SUBMITTED);
        }
    }

    /**
     * WebSocket 세션 disconnect 처리. MZ는 라운드별 timeout 기반이라 즉시 종료는 없지만,
     * 현재 라운드의 submitted에 disconnect한 사용자를 멱등 등록하여 ranking 계산 안정성 확보.
     */
    public void handleDisconnect(String sessionId) {
        MzTypingSessionRegistry.SessionBinding binding = sessionRegistry.remove(sessionId);
        if (binding == null) return;

        if (sessionRegistry.hasActiveSession(binding.roomId(), binding.userId())) {
            return;
        }

        String roomId = binding.roomId();
        Long userId = binding.userId();

        Round round = roundRepository.findById(roomId).orElse(null);
        if (round == null) return;  // 이미 게임 종료

        if (submittedRepository.existsBy(roomId, round.roundNumber(), userId)) return;
        submittedRepository.save(roomId, round.roundNumber(), userId);
    }

    private void bindCurrentSession(String roomId, Long userId) {
        try {
            String sessionId = SimpAttributesContextHolder.currentAttributes().getSessionId();
            sessionRegistry.bind(sessionId, roomId, userId);
        } catch (IllegalStateException ignored) {
            // STOMP context 외부 호출 — 무시
        }
    }

    /** FE wordAccuracyPercent 와 동일: UTF-16 인덱스 기준 위치 일치 글자 수. */
    private static int countMatchingPrefixChars(String original, String typed) {
        if (original == null || original.isEmpty()) {
            return 0;
        }
        String t = typed != null ? typed : "";
        int correct = 0;
        int n = original.length();
        for (int i = 0; i < n; i++) {
            if (i < t.length() && original.charAt(i) == t.charAt(i)) {
                correct++;
            }
        }
        return correct;
    }

    private static int countCorrectCharsFromResults(List<WordResult> results) {
        if (results == null || results.isEmpty()) {
            return 0;
        }
        int sum = 0;
        for (WordResult r : results) {
            sum += countMatchingPrefixChars(r.original(), r.typed());
        }
        return sum;
    }

    private static int countFullyMatchedWords(List<WordResult> results) {
        if (results == null || results.isEmpty()) {
            return 0;
        }
        int n = 0;
        for (WordResult r : results) {
            String o = r.original();
            if (o != null && o.equals(r.typed())) {
                n++;
            }
        }
        return n;
    }

    /** FE mzRoundTargetCodePointCount 와 동일: 단어별 Unicode 코드포인트 수 합. */
    private static int mzTargetCodePointCount(List<String> words) {
        int n = 0;
        for (String w : words) {
            if (w == null) {
                continue;
            }
            n += w.codePointCount(0, w.length());
        }
        return n;
    }

    private static double clampAccuracy(double v) {
        return Math.max(0.0, Math.min(100.0, v));
    }

    private static int clampScore(int v) {
        return Math.max(0, Math.min(v, MAX_SUBMISSION_SCORE));
    }
}