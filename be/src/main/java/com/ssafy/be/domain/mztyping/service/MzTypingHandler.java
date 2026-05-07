package com.ssafy.be.domain.mztyping.service;

import com.ssafy.be.domain.game.entity.type.GameType;
import com.ssafy.be.domain.game.event.GameEndedEvent;
import com.ssafy.be.domain.game.service.GameHandler;
import com.ssafy.be.domain.mztyping.dto.request.TypingSubmitRequest;
import com.ssafy.be.domain.mztyping.dto.request.WordResult;
import com.ssafy.be.domain.mztyping.dto.response.TypingEndBroadcast;
import com.ssafy.be.domain.mztyping.dto.response.TypingEndResponse;
import com.ssafy.be.domain.mztyping.dto.response.TypingRoundCloseBroadcast;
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
import static com.ssafy.be.global.websocket.publisher.type.RoomEventType.TYPING_ROUND_CLOSE;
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

        /*
         * 1) playEndsAt 에 맞춰 TYPING_ROUND_CLOSE 브로드캐스트 → 클라가 즉시 SUBMIT (클라 시계와 무관).
         * 2) 그 후 ROUND_END_SUBMIT_GRACE_MS 동안 STOMP 수신을 기다린 뒤 endRound → TYPING_END.
         */
        long delayUntilPlayEndMs = Math.max(0L, playEndsAtEpochMs - System.currentTimeMillis());
        scheduleMzRoundEnd(roomId, delayUntilPlayEndMs, () -> {
            TypingRoundCloseBroadcast closePayload =
                    TypingRoundCloseBroadcast.of(roundNumber, playEndsAtEpochMs);
            roomPublisher.publish(
                    RoomPublishTask.of(BROADCAST, TYPING_ROUND_CLOSE, roomId, null, closePayload));
            scheduleMzRoundEnd(
                    roomId,
                    ROUND_END_SUBMIT_GRACE_MS,
                    () -> endRound(room, roundNumber));
        });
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
        ranked.sort(Comparator.comparingInt(Submission::matchedWordCount)
                .reversed()
                .thenComparingLong(Submission::userId));

        return RankBasedScoreCalculator.compute(ranked, s -> (double) s.matchedWordCount(), n).stream()
                .map(r -> {
                    Submission submission = r.entry();
                    String nickname = guestRepository.findById(submission.userId())
                            .map(Guest::nickname)
                            .orElse(null);
                    return TypingEndResponse.of(nickname, r.rank(), submission, totalWords);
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

    public void submitTyping(TypingSubmitRequest request, Object rawPayload, String roomId, Long userId) {
        Round round = roundRepository.findById(roomId)
                .orElseThrow(() -> new BusinessException(MZTypingErrorType.ROUND_NOT_FOUND));

        // sessionId binding — disconnect 시 해당 사용자 식별을 위해 메시지마다 멱등 등록
        bindCurrentSession(roomId, userId);

        // 이미 Redis에 제출 본문이 있으면 거부. submitted 집합만 보지 않음 — disconnect 시 submitted만 찍히면
        // 실제 TYPING_SUBMIT이 ALREADY_SUBMITTED로 막혀 랭킹이 전원 0이 되는 버그가 난다.
        int currentRn = round.roundNumber();
        Integer reqRn = request.roundNumber();
        int targetRound;
        if (reqRn == null) {
            targetRound = currentRn;
        } else {
            if (reqRn < 1 || reqRn > TOTAL_ROUNDS) {
                throw new BusinessException(MZTypingErrorType.ROUND_NOT_FOUND);
            }
            if (reqRn > currentRn) {
                // Redis에 아직 다음 라운드만 있는데 클라가 미래 라운드로 제출
                throw new BusinessException(MZTypingErrorType.ROUND_NOT_FOUND);
            }
            targetRound = reqRn;
        }

        validateAlreadySubmitted(roomId, userId, targetRound);

        int fromResWords = countFullyMatchedWords(request.results());
        int bodyWords = Math.max(0, request.matchedWordCount());
        int scoreField = Math.max(0, request.score());
        int fromRawMap = extractMatchedWordCountFromPayload(rawPayload);
        int rawMatched = Math.max(Math.max(Math.max(fromResWords, bodyWords), scoreField), fromRawMap);
        int wordCap;
        if (targetRound == currentRn) {
            wordCap = round.words().isEmpty() ? WORDS_PER_ROUND : round.words().size();
        } else {
            // 이전 라운드 지연 제출: Redis 라운드 메타는 이미 다음 라운드로 덮였을 수 있음
            wordCap = WORDS_PER_ROUND;
        }
        // 맞춘 단어 수가 요청에 있으면 반드시 반영. 수신 지연·시계 차로 시간 조건만 보고 0점 처리하지 않음.
        int matchedWords = 0;
        if (rawMatched > 0) {
            matchedWords = wordCap > 0 ? Math.min(wordCap, rawMatched) : rawMatched;
        }

        // 라운드 순위·Redis z점수·방 누적 합산: 맞춘 단어 수만 사용(정확도·콤보·남은 시간 등 미반영).
        int score = matchedWords;
        Submission submission = Submission.of(userId, 0.0, 0L, score, 0, 0, matchedWords);
        submittedRepository.save(roomId, targetRound, userId);
        submissionRepository.save(roomId, targetRound, submission);

        TypingSubmitResponse response = TypingSubmitResponse.of(targetRound, submission);
        roomPublisher.publish(RoomPublishTask.of(PRIVATE, TYPING_RESULT, roomId, userId, response));
    }

    private void validateAlreadySubmitted(String roomId, Long userId, int roundNumber) {
        if (submissionRepository.existsForUser(roomId, roundNumber, userId)) {
            throw new BusinessException(MZTypingErrorType.ALREADY_SUBMITTED);
        }
    }

    /**
     * GameHandler.handleResync 구현 — Shell의 ROOM_RESYNC 흐름에서 호출됨.
     * 진행 중인 라운드가 있으면 PRIVATE TYPING_START 재발행. roundRepository에서 현재 Round
     * 가져와 그 startedAt(=playableAt)으로부터 scheduledStartAt/playStartsAt/playEndsAt 재계산.
     */
    @Override
    public boolean handleResync(String roomId, Long userId) {
        Round round = roundRepository.findById(roomId).orElse(null);
        if (round == null) return false;

        long playStartsAtEpochMs = round.startedAt()
                .atZone(ZoneId.systemDefault()).toInstant().toEpochMilli();
        long scheduledStartAt = playStartsAtEpochMs - GO_SEQUENCE_SECONDS * 1000L;
        long playEndsAtEpochMs = playStartsAtEpochMs + (long) round.timeLimitSec() * 1000L;

        TypingStartResponse response = TypingStartResponse.of(
                roomId,
                System.currentTimeMillis(),
                scheduledStartAt,
                playStartsAtEpochMs,
                playEndsAtEpochMs,
                round.timeLimitSec(),
                round.roundNumber(),
                round.totalRounds(),
                round.words()
        );
        roomPublisher.publish(RoomPublishTask.of(
                com.ssafy.be.global.websocket.publisher.type.DestType.PRIVATE,
                TYPING_START, roomId, userId, response));
        return true;
    }

    /**
     * 세션별 바인딩만 해제. 라운드 submitted에 마킹하지 않음 — STOMP가 잠깐 끊겼다 붙는 동안
     * submitted만 세워 두면 이후 실제 TYPING_SUBMIT이 막혀 맞춘 단어 수가 Redis에 안 남는다.
     */
    public void handleDisconnect(String sessionId) {
        MzTypingSessionRegistry.SessionBinding binding = sessionRegistry.remove(sessionId);
        if (binding == null) return;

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

    private static int extractMatchedWordCountFromPayload(Object rawPayload) {
        if (!(rawPayload instanceof Map<?, ?> m)) {
            return 0;
        }
        int best = 0;
        for (String key : List.of("matchedWordCount", "matched_word_count", "score")) {
            Object v = m.get(key);
            int n = parseNonNegativeInt(v);
            if (n > best) {
                best = n;
            }
        }
        return best;
    }

    private static int parseNonNegativeInt(Object v) {
        if (v == null) {
            return 0;
        }
        if (v instanceof Number n) {
            return Math.max(0, n.intValue());
        }
        if (v instanceof String s) {
            try {
                return Math.max(0, Integer.parseInt(s.trim()));
            } catch (NumberFormatException ignored) {
                return 0;
            }
        }
        return 0;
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

}