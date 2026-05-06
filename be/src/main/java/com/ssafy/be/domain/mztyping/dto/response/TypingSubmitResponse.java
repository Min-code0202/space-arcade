package com.ssafy.be.domain.mztyping.dto.response;

import com.ssafy.be.domain.mztyping.model.Submission;
import lombok.Builder;

@Builder
public record TypingSubmitResponse(
        int roundNumber,
        /** 랭킹과 동일: 맞춘 완전 일치 단어 수 */
        int matchedWordCount
) {
    public static TypingSubmitResponse of(int roundNumber, Submission submission) {
        return TypingSubmitResponse.builder()
                .roundNumber(roundNumber)
                .matchedWordCount(submission.matchedWordCount())
                .build();
    }
}
