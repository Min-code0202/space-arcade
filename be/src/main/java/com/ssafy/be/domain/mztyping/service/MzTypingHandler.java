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
import java.time.temporal.ChronoUnit;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.stream.IntStream;

import static com.ssafy.be.global.websocket.publisher.type.DestType.BROADCAST;
import static com.ssafy.be.global.websocket.publisher.type.DestType.PRIVATE;
import static com.ssafy.be.global.websocket.publisher.type.RoomEventType.TYPING_END;
import static com.ssafy.be.global.websocket.publisher.type.RoomEventType.TYPING_RESULT;
import static com.ssafy.be.global.websocket.publisher.type.RoomEventType.TYPING_START;

@Slf4j
@Service
@RequiredArgsConstructor
public class MzTypingHandler implements GameHandler {
    private static final int TOTAL_ROUNDS = 2;
    private static final int TOP_N = 5;
    private static final int ROUND_TIME_LIMIT_SECONDS = 30;
    private static final int ROUND_PRE_SYNC_SECONDS = 7;
    private static final int GO_SEQUENCE_SECONDS = 4;
    private static final int ROUND_INTERVAL_SECONDS = 7;
    private static final int WORDS_PER_ROUND = 50;
    private static final int MAX_SUBMISSION_SCORE = 1_000_000;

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

        List<Submission> topN = submissionRepository.findTopN(roomId, roundNumber, TOP_N);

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

        List<Submission> allSubmissions = submissionRepository.findAll(roomId, roundNumber);
        increaseTotalScore(allSubmissions, roomId);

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

        end(room);
    }

    /**
     * 방 전원 기준 N — DASH/BULLET과 동일하게 {@code N − rank + 1} 환산.
     * 미제출·0점은 동일 점수군으로 묶어 1224 순위 적용 후 전원에게 zIncrBy.
     */
    private void increaseTotalScore(List<Submission> allSubmissions, String roomId) {
        List<Participant> participants = roomParticipantRepository.findAll(roomId);
        if (participants.isEmpty()) {
            return;
        }
        int n = participants.size();
        Map<Long, Submission> byUserId = new HashMap<>();
        for (Submission s : allSubmissions) {
            byUserId.put(s.userId(), s);
        }
        List<Submission> ranked = new ArrayList<>(participants.size());
        for (Participant p : participants) {
            ranked.add(byUserId.getOrDefault(p.userId(), Submission.of(p.userId(), 0, 0, 0, 0)));
        }
        ranked.sort(Comparator.comparingInt(Submission::score)
                .reversed()
                .thenComparingLong(Submission::userId));

        RankBasedScoreCalculator.compute(ranked, Submission::score, n)
                .forEach(r -> roomTotalScoreRepository.save(roomId, r.entry().userId(), r.rankBasedScore()));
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

        Submission submission = Submission.of(userId, accuracy, elapsedMs, score, combo);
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

    private static double clampAccuracy(double v) {
        return Math.max(0.0, Math.min(100.0, v));
    }

    private static int clampScore(int v) {
        return Math.max(0, Math.min(v, MAX_SUBMISSION_SCORE));
    }
}