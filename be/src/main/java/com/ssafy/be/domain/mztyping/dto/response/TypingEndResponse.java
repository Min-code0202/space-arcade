package com.ssafy.be.domain.mztyping.dto.response;

import com.ssafy.be.domain.mztyping.model.Submission;
import lombok.Builder;

@Builder
public record TypingEndResponse(
        String nickname,
        int rank,
        int score,
        long elapsedMs,
        double accuracy,
        int combo,
        /** 제출 시 집계한 위치 일치 맞힌 글자 수(사용자별). */
        int correctCharCount
) {
    public static TypingEndResponse of(
            String nickname,
            int rank,
            Submission submission,
            int targetCharCount
    ) {
        int v = Math.max(0, submission.correctCharCount());
        int capped = targetCharCount > 0 ? Math.min(targetCharCount, v) : v;
        return TypingEndResponse.builder()
                .nickname(nickname)
                .rank(rank)
                .score(submission.score())
                .elapsedMs(submission.elapsedMs())
                .accuracy(submission.accuracy())
                .combo(submission.combo())
                .correctCharCount(capped)
                .build();
    }
}
