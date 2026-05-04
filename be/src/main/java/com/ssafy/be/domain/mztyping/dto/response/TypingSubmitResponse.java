package com.ssafy.be.domain.mztyping.dto.response;

import com.ssafy.be.domain.mztyping.model.Submission;
import lombok.Builder;

@Builder
public record TypingSubmitResponse(
        int roundNumber,
        double accuracy,
        long elapsedMs,
        int score,
        int combo,
        int correctCharCount,
        int matchedWordCount
) {
    public static TypingSubmitResponse of(int roundNumber, Submission submission) {
        return TypingSubmitResponse.builder()
                .roundNumber(roundNumber)
                .accuracy(submission.accuracy())
                .elapsedMs(submission.elapsedMs())
                .score(submission.score())
                .combo(submission.combo())
                .correctCharCount(submission.correctCharCount())
                .matchedWordCount(submission.matchedWordCount())
                .build();
    }
}
