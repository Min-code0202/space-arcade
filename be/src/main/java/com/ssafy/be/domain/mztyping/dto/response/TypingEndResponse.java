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
        int combo
) {
    public static TypingEndResponse of(String nickname, int rank, Submission submission) {
        return TypingEndResponse.builder()
                .nickname(nickname)
                .rank(rank)
                .score(submission.score())
                .elapsedMs(submission.elapsedMs())
                .accuracy(submission.accuracy())
                .combo(submission.combo())
                .build();
    }
}
