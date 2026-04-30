package com.ssafy.be.domain.mztyping.service;

import com.ssafy.be.domain.game.entity.type.GameType;
import com.ssafy.be.domain.game.event.GameEndedEvent;
import com.ssafy.be.domain.game.service.GameHandler;
import com.ssafy.be.domain.mztyping.dto.request.TypingSubmitRequest;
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
import org.springframework.stereotype.Service;

import java.time.Instant;
import java.time.LocalDateTime;
import java.time.ZoneId;
import java.time.temporal.ChronoUnit;
import java.util.List;
import java.util.stream.IntStream;

import static com.ssafy.be.global.websocket.publisher.type.DestType.BROADCAST;
import static com.ssafy.be.global.websocket.publisher.type.DestType.PRIVATE;
import static com.ssafy.be.global.websocket.publisher.type.RoomEventType.*;

@Slf4j
@Service
@RequiredArgsConstructor
public class MzTypingHandler implements GameHandler {
    private static final int TOTAL_ROUNDS = 2;
    private static final int TOP_N = 5;
    /** 실제 타이핑 가능 시간(초). 클라이언트 HUD·제출과 동일해야 한다. */
    private static final int ROUND_TIME_LIMIT_SECONDS = 30;
    /**
     * 2번째+ 라운드의 TYPING_START 직후 클라 동기(WaitingForSync) 구간.
     * 1번째 라운드는 GameService에서 단일 소스로 전달된 scheduledStartAt을 그대로 사용.
     */
    private static final int ROUND_PRE_SYNC_SECONDS = 7;
    /** GameScreen 3·2·1·GO 카운트다운 */
    private static final int GO_SEQUENCE_SECONDS = 4;
    /** TYPING_END 이후 다음 라운드 TYPING_START까지(랭킹 노출·짧은 대기). FE MZ_ROUND_GAP_SECONDS와 동기.*/
    private static final int ROUND_INTERVAL_SECONDS = 7;
    /** 라운드 시작 시 한 번에 내려주는 단어(문장) 개수 */
    private static final int WORDS_PER_ROUND = 50;
    /** 클라이언트 제출 점수 상한(비정상 값 완화) */
    private static final int MAX_SUBMISSION_SCORE = 1_000_000;

    private final MZTypingRoundRepository roundRepository;
    private final MZTypingSubmittedRepository submittedRepository;
    private final MZTypingSubmissionRepository submissionRepository;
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
        // playableAt = scheduledStartAt + GO_SEQUENCE_SECONDS — GO 카운트다운 끝나는 시점.
        LocalDateTime playableAt = Instant.ofEpochMilli(scheduledStartAt + GO_SEQUENCE_SECONDS * 1000L)
                .atZone(ZoneId.systemDefault())
                .toLocalDateTime();
        Round round = Round.of(roundNumber, TOTAL_ROUNDS, words, ROUND_TIME_LIMIT_SECONDS, playableAt);
        roundRepository.save(roomId, round);

        TypingStartResponse response = TypingStartResponse.of(
                roomId,
                nowEpochMs,
                scheduledStartAt,
                round.timeLimitSec(),
                roundNumber,
                TOTAL_ROUNDS,
                round.words()
        );
        roomPublisher.publish(RoomPublishTask.of(BROADCAST, TYPING_START, roomId, null, response));

        // endRound 예약: scheduledStartAt 도달까지의 잔여 시간 + GO 시퀀스 + 라운드 시간.
        long remainingUntilStartMs = Math.max(0L, scheduledStartAt - nowEpochMs);
        int secondsUntilEnd = (int) Math.ceil(remainingUntilStartMs / 1000.0)
                + GO_SEQUENCE_SECONDS
                + ROUND_TIME_LIMIT_SECONDS;
        roomScheduler.scheduleTask(roomId, secondsUntilEnd, () -> endRound(room, roundNumber));
    }

    private List<String> pickRandomWordContents() {
        return MzTypingWordBank.pickDistinctRandom(WORDS_PER_ROUND);
    }

    private void endRound(Room room, int roundNumber) {
        String roomId = room.roomId();

        // 상위 N명 제출 조회 (zRevRange로 score 내림차순 정렬됨)
        List<Submission> topN = submissionRepository.findTopN(roomId, roundNumber, TOP_N);

        // 해당 라운드 결과 broadcast.
        // 동점자는 같은 rank로 표시되도록 1224 competition ranking 적용
        // (rankBasedScore는 여기선 미사용 — 누적 점수는 increaseTotalScore에서 별도 처리).
        List<TypingEndResponse> response = RankBasedScoreCalculator
                .compute(topN, Submission::score, topN.size())
                .stream()
                .map(r -> {
                    Submission submission = r.entry();
                    String nickname = guestRepository.findById(submission.userId())
                            .map(Guest::nickname)
                            .orElse(null);
                    return TypingEndResponse.of(nickname, r.rank(), submission);
                })
                .toList();

        roomPublisher.publish(RoomPublishTask.of(BROADCAST, TYPING_END, roomId, null, response));

        // 라운드 전체 제출 기준으로 총점 누적 (순위 역산)
        List<Submission> allSubmissions = submissionRepository.findAll(roomId, roundNumber);
        increaseTotalScore(room, allSubmissions, roomId);

        // 라운드 남았을 경우 다음 라운드 시작 예약.
        // 다음 라운드의 scheduledStartAt = 예약 시각(ROUND_INTERVAL_SECONDS 후) + ROUND_PRE_SYNC_SECONDS.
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

        // 게임 종료
        end(room);
    }

    private void increaseTotalScore(Room room, List<Submission> allSubmissions, String roomId) {
        // room.participantCount()는 호스트 중복 카운트 버그 → 실제 등록된 참가자 수로 직접 계산.
        // allSubmissions는 zRevRange로 score 내림차순 정렬되어 있음.
        // 1224 ranking + N - rank + 1 변환은 RankBasedScoreCalculator가 담당
        // (기존엔 i+1을 rank로 써서 동점자에게 다른 점수가 나가던 버그를 함께 수정).
        int n = roomParticipantRepository.findAll(roomId).size();
        RankBasedScoreCalculator.compute(allSubmissions, Submission::score, n)
                .forEach(r -> roomTotalScoreRepository.save(roomId, r.entry().userId(), r.rankBasedScore()));
    }

    public void submitTyping(TypingSubmitRequest request, String roomId, Long userId) {
        Round round = roundRepository.findById(roomId)
                .orElseThrow(() -> new BusinessException(MZTypingErrorType.ROUND_NOT_FOUND));

        // 이미 제출했는지 검증
        validateAlreadySubmitted(roomId, userId, round);

        // 클라이언트 채점 결과 수신 (라운드 시간 초과 시 점수 무효)
        LocalDateTime submittedAt = LocalDateTime.now();
        boolean withinLimit = round.isWithinTimeLimit(submittedAt);

        double accuracy = withinLimit ? clampAccuracy(request.accuracy()) : 0.0;
        long elapsedMs = withinLimit ? Math.max(0L, request.elapsedMs()) : ChronoUnit.MILLIS.between(round.startedAt(), submittedAt);
        int score = withinLimit ? clampScore(request.score()) : 0;
        int combo = withinLimit ? Math.max(0, request.combo()) : 0;

        Submission submission = Submission.of(userId, accuracy, elapsedMs, score, combo);
        submittedRepository.save(roomId, round.roundNumber(), userId);
        submissionRepository.save(roomId, round.roundNumber(), submission);

        // 개인 점수 private 전달
        TypingSubmitResponse response = TypingSubmitResponse.of(round.roundNumber(), submission);
        roomPublisher.publish(RoomPublishTask.of(PRIVATE, TYPING_RESULT, roomId, userId, response));
    }

    private void validateAlreadySubmitted(String roomId, Long userId, Round round) {
        if (submittedRepository.existsBy(roomId, round.roundNumber(), userId)) {
            throw new BusinessException(MZTypingErrorType.ALREADY_SUBMITTED);
        }
    }

    private static double clampAccuracy(double v) {
        return Math.max(0.0, Math.min(100.0, v));
    }

    private static int clampScore(int v) {
        return Math.max(0, Math.min(v, MAX_SUBMISSION_SCORE));
    }
}
