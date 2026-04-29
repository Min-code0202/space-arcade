package com.ssafy.be.domain.mztyping.service;

import com.ssafy.be.domain.game.entity.type.GameType;
import com.ssafy.be.domain.game.event.GameEndedEvent;
import com.ssafy.be.domain.game.service.GameHandler;
import com.ssafy.be.domain.mztyping.dto.request.TypingSubmitRequest;
import com.ssafy.be.domain.mztyping.dto.request.WordResult;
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
import java.util.List;
import java.util.stream.Collectors;
import java.util.stream.IntStream;

import static com.ssafy.be.global.websocket.publisher.type.DestType.BROADCAST;
import static com.ssafy.be.global.websocket.publisher.type.DestType.PRIVATE;
import static com.ssafy.be.global.websocket.publisher.type.RoomEventType.*;

@Slf4j
@Service
@RequiredArgsConstructor
public class MzTypingHandler implements GameHandler {
    private static final int TOTAL_ROUNDS = 10;
    private static final int TOP_N = 5;
    private static final int ROUND_TIME_LIMIT_SECONDS = 10;
    private static final int ROUND_INTERVAL_SECONDS = 3;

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

        // 랜덤 문장 조회 TODO: init에서 미리 랜덤 N개 세팅하는걸로 수정
        Sentence sentence = sentenceRepository.findRandom()
                .orElseThrow(() -> new BusinessException(MZTypingErrorType.SENTENCE_NOT_FOUND));

        // 라운드 정보 저장
        LocalDateTime now = LocalDateTime.now();
        Round round = Round.of(roundNumber, TOTAL_ROUNDS, sentence, now);
        roundRepository.save(roomId, round);

        long nowEpochMs = now.atZone(ZoneId.systemDefault()).toInstant().toEpochMilli();
        TypingStartResponse response = TypingStartResponse.of(
                roomId,
                nowEpochMs,
                nowEpochMs,
                sentence.getTimeLimit(),
                roundNumber,
                TOTAL_ROUNDS,
                List.of(sentence.getContent())
        );
        roomPublisher.publish(RoomPublishTask.of(BROADCAST, TYPING_START, roomId, null, response));

        // 라운드 종료 예약
        roomScheduler.scheduleTask(roomId, ROUND_TIME_LIMIT_SECONDS, () -> endRound(room, roundNumber));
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

        // 사용자 입력 타이핑 채점 (배치 results: typed는 순서대로 이어붙여 단일 문장과 비교. 전체 배치 채점은 후속 커밋)
        List<WordResult> results = request.results() != null ? request.results() : List.of();
        String typed = results.stream().map(WordResult::typed).collect(Collectors.joining());

        LocalDateTime submittedAt = LocalDateTime.now();
        boolean withinLimit = round.isWithinTimeLimit(submittedAt);

        long elapsedMs = ChronoUnit.MILLIS.between(round.startedAt(), submittedAt);
        long remainingMs = (long) round.timeLimitSec() * 1000 - elapsedMs;
        double accuracy = withinLimit ? calculateAccuracy(typed, round.sentenceContent()) : 0.0;
        int score = withinLimit ? calculateScore(accuracy, (int) (remainingMs / 1000)) : 0;

        // 제출 정보 및 이력 저장
        Submission submission = Submission.of(userId, accuracy, elapsedMs, score);
        submittedRepository.save(roomId, round.roundNumber(), userId);
        submissionRepository.save(roomId, round.roundNumber(), submission);

        // 개인 점수 private 전달
        TypingSubmitResponse response = TypingSubmitResponse.of(round.roundNumber(), submission);
        roomPublisher.publish(RoomPublishTask.of(PRIVATE, TYPING_RESULT, roomId, userId, response));
    }

    /*
     * 두 문자열을 앞에서부터 문자 단위로 비교해 정확도(%) 반환.
     */
    private double calculateAccuracy(String submitted, String original) {
        if (original == null || original.isEmpty()) {
            return 0.0;
        }
        int matches = 0;

        int len = Math.min(submitted.length(), original.length());

        for (int i = 0; i < len; i++) {
            if (submitted.charAt(i) == original.charAt(i)) matches++;
        }

        return Math.round((double) matches / original.length() * 1000.0) / 10.0;
    }

    private int calculateScore(double accuracy, int remainingSec) {
        int base = (int) (accuracy * 10);
        int speed = remainingSec * 10;

        // TODO: 추후 콤보 점수 추가

        return base + speed;
    }

    private void validateAlreadySubmitted(String roomId, Long userId, Round round) {
        if (submittedRepository.existsBy(roomId, round.roundNumber(), userId)) {
            throw new BusinessException(MZTypingErrorType.ALREADY_SUBMITTED);
        }
    }
}
