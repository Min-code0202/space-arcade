package com.ssafy.be.domain.mztyping.model;

import lombok.Builder;

@Builder
public record Submission(
        long userId,
        double accuracy,
        long elapsedMs,
        int score,
        int combo
) {
    public static Submission of(long userId, double accuracy, long elapsedMs, int score) {
        return of(userId, accuracy, elapsedMs, score, 0);
    }

    public static Submission of(long userId, double accuracy, long elapsedMs, int score, int combo) {
        return Submission.builder()
                .userId(userId)
                .accuracy(accuracy)
                .elapsedMs(elapsedMs)
                .score(score)
                .combo(combo)
                .build();
    }
}
