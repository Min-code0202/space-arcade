package com.ssafy.be.domain.mztyping.dto.response;

import com.ssafy.be.domain.mztyping.model.Submission;
import lombok.Builder;

@Builder
public record TypingEndResponse(
        String nickname,
        int rank,
        /** 랭킹·표시 점수 = 맞춘 완전 일치 단어 수(그 외 지표 없음) */
        int matchedWordCount
) {
    public static TypingEndResponse of(
            String nickname,
            int rank,
            Submission submission,
            int totalWords
    ) {
        int mw = Math.max(0, submission.matchedWordCount());
        int mwCapped = totalWords > 0 ? Math.min(totalWords, mw) : mw;
        return TypingEndResponse.builder()
                .nickname(nickname)
                .rank(rank)
                .matchedWordCount(mwCapped)
                .build();
    }
}
