package com.ssafy.be.domain.mztyping.model;

import lombok.Builder;

@Builder
public record Submission(
        long userId,
        double accuracy,
        long elapsedMs,
        int score,
        int combo,
        /** 단어별 original vs typed 위치 일치 글자 수 합(라운드 랭킹 표시). */
        int correctCharCount
) {
    public static Submission of(long userId, double accuracy, long elapsedMs, int score) {
        return of(userId, accuracy, elapsedMs, score, 0, 0);
    }

    public static Submission of(long userId, double accuracy, long elapsedMs, int score, int combo) {
        return of(userId, accuracy, elapsedMs, score, combo, 0);
    }

    public static Submission of(
            long userId,
            double accuracy,
            long elapsedMs,
            int score,
            int combo,
            int correctCharCount
    ) {
        return Submission.builder()
                .userId(userId)
                .accuracy(accuracy)
                .elapsedMs(elapsedMs)
                .score(score)
                .combo(combo)
                .correctCharCount(Math.max(0, correctCharCount))
                .build();
    }
}
