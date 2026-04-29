package com.ssafy.be.domain.mztyping.service;

import com.ssafy.be.domain.game.entity.type.GameType;
import com.ssafy.be.domain.game.event.GameEndedEvent;
import com.ssafy.be.domain.game.service.GameHandler;
import com.ssafy.be.domain.mztyping.dto.request.TypingSubmitRequest;
import com.ssafy.be.domain.mztyping.dto.response.TypingEndResponse;
import com.ssafy.be.domain.mztyping.dto.response.TypingStartResponse;
import com.ssafy.be.domain.mztyping.dto.response.TypingSubmitResponse;
import com.ssafy.be.domain.mztyping.entity.Sentence;
import com.ssafy.be.domain.mztyping.exception.MZTypingErrorType;
import com.ssafy.be.domain.mztyping.model.Round;
import com.ssafy.be.domain.mztyping.model.Submission;
import com.ssafy.be.domain.mztyping.repository.MZTypingRoundRepository;
import com.ssafy.be.domain.mztyping.repository.MZTypingSubmissionRepository;
import com.ssafy.be.domain.mztyping.repository.MZTypingSubmittedRepository;
import com.ssafy.be.domain.mztyping.repository.SentenceRepository;
import com.ssafy.be.domain.room.model.Room;
import com.ssafy.be.domain.room.repository.RoomTotalScoreRepository;
import com.ssafy.be.domain.room.scheduler.RoomScheduler;
import com.ssafy.be.domain.user.model.Guest;
import com.ssafy.be.domain.user.repository.GuestRepository;
import com.ssafy.be.global.exception.BusinessException;
import com.ssafy.be.global.websocket.dto.RoomPublishTask;
import com.ssafy.be.global.websocket.publisher.RoomPublisher;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.context.ApplicationEventPublisher;
import org.springframework.stereotype.Service;

import java.time.LocalDateTime;
import java.time.ZoneId;
import java.time.temporal.ChronoUnit;
import java.util.ArrayList;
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
    /** 라운드 하나당 플레이 가능 시간(초). 클라이언트 타이머와 동일해야 한다. */
    private static final int ROUND_TIME_LIMIT_SECONDS = 30;
    private static final int ROUND_INTERVAL_SECONDS = 3;
    /** 라운드 시작 시 한 번에 내려주는 단어(문장) 개수 */
    private static final int WORDS_PER_ROUND = 15;
    /** 클라이언트 제출 점수 상한(비정상 값 완화) */
    private static final int MAX_SUBMISSION_SCORE = 1_000_000;

    private final SentenceRepository sentenceRepository;
    private final MZTypingRoundRepository roundRepository;
    private final MZTypingSubmittedRepository submittedRepository;
    private final MZTypingSubmissionRepository submissionRepository;
    private final GuestRepository guestRepository;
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
        // TODO: 문장 랜덤 세팅
    }

    @Override
    public void start(Room room) {
        runRound(room, 1);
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

    private void runRound(Room room, int roundNumber) {
        String roomId = room.roomId();

        List<String> words = pickRandomWordContents();

        LocalDateTime now = LocalDateTime.now();
        Round round = Round.of(roundNumber, TOTAL_ROUNDS, words, ROUND_TIME_LIMIT_SECONDS, now);
        roundRepository.save(roomId, round);

        long nowEpochMs = now.atZone(ZoneId.systemDefault()).toInstant().toEpochMilli();
        TypingStartResponse response = TypingStartResponse.of(
                roomId,
                nowEpochMs,
                nowEpochMs,
                round.timeLimitSec(),
                roundNumber,
                TOTAL_ROUNDS,
                round.words()
        );
        roomPublisher.publish(RoomPublishTask.of(BROADCAST, TYPING_START, roomId, null, response));

        roomScheduler.scheduleTask(roomId, round.timeLimitSec(), () -> endRound(room, roundNumber));
    }

    private List<String> pickRandomWordContents() {
        List<Sentence> picked = sentenceRepository.findRandomDistinct(WORDS_PER_ROUND);
        if (picked.isEmpty()) {
            throw new BusinessException(MZTypingErrorType.SENTENCE_NOT_FOUND);
        }
        List<String> words = new ArrayList<>(WORDS_PER_ROUND);
        for (Sentence s : picked) {
            words.add(s.getContent());
        }
        while (words.size() < WORDS_PER_ROUND) {
            Sentence extra = sentenceRepository.findRandom()
                    .orElseThrow(() -> new BusinessException(MZTypingErrorType.SENTENCE_NOT_FOUND));
            words.add(extra.getContent());
        }
        return words;
    }

    private void endRound(Room room, int roundNumber) {
        String roomId = room.roomId();

        // 상위 N명 제출 조회
        List<Submission> topN = submissionRepository.findTopN(roomId, roundNumber, TOP_N);

        // 해당 라운드 결과 broadcast
        List<TypingEndResponse> response = IntStream.range(0, topN.size())
                .mapToObj(i -> {
                    Submission submission = topN.get(i);

                    String nickname = guestRepository.findById(submission.userId())
                            .map(Guest::nickname)
                            .orElse(null);

                    return TypingEndResponse.of(nickname, i + 1, submission);
                }).toList();

        roomPublisher.publish(RoomPublishTask.of(BROADCAST, TYPING_END, roomId, null, response));

        // 라운드 전체 제출 기준으로 총점 누적 (순위 역산)
        List<Submission> allSubmissions = submissionRepository.findAll(roomId, roundNumber);
        increaseTotalScore(room, allSubmissions, roomId);

        // 라운드 남았을 경우 다음 라운드 시작 예약
        if (roundNumber < TOTAL_ROUNDS) {
            roomScheduler.scheduleTask(roomId, ROUND_INTERVAL_SECONDS, () -> runRound(room, roundNumber + 1));
            return;
        }

        // 게임 종료
        end(room);
    }

    private void increaseTotalScore(Room room, List<Submission> allSubmissions, String roomId) {
        IntStream.range(0, allSubmissions.size())
                .forEach(i -> {
                    int rank = i + 1;

                    double totalScore = room.participantCount() - rank + 1;

                    roomTotalScoreRepository.save(roomId, allSubmissions.get(i).userId(), totalScore);
                });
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
