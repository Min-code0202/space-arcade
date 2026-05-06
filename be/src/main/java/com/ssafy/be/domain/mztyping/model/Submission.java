package com.ssafy.be.domain.mztyping.model;

import com.fasterxml.jackson.annotation.JsonIgnoreProperties;
import lombok.Builder;

@JsonIgnoreProperties(ignoreUnknown = true)
@Builder
public record Submission(
        long userId,
        double accuracy,
        long elapsedMs,
        int score,
        int combo,
        /** UTF-16 기준 맞춘 글자 수 합. */
        int correctCharCount,
        /** original 과 typed 가 완전히 같은 단어 개수(플레이 Words 지표와 동일). */
        int matchedWordCount
) {
    public static Submission of(long userId, double accuracy, long elapsedMs, int score) {
        return of(userId, accuracy, elapsedMs, score, 0, 0, 0);
    }

    public static Submission of(long userId, double accuracy, long elapsedMs, int score, int combo) {
        return of(userId, accuracy, elapsedMs, score, combo, 0, 0);
    }

    public static Submission of(
            long userId,
            double accuracy,
            long elapsedMs,
            int score,
            int combo,
            int correctCharCount
    ) {
        return of(userId, accuracy, elapsedMs, score, combo, correctCharCount, 0);
    }

    public static Submission of(
            long userId,
            double accuracy,
            long elapsedMs,
            int score,
            int combo,
            int correctCharCount,
            int matchedWordCount
    ) {
        return Submission.builder()
                .userId(userId)
                .accuracy(accuracy)
                .elapsedMs(elapsedMs)
                .score(score)
                .combo(combo)
                .correctCharCount(Math.max(0, correctCharCount))
                .matchedWordCount(Math.max(0, matchedWordCount))
                .build();
    }
}
