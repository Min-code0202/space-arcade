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
        /** 맞춘 글자 수(상한: 라운드 제시 글자 수). */
        int correctCharCount,
        /** 완전 일치 단어 수(상한: 라운드 단어 수). */
        int matchedWordCount
) {
    public static TypingEndResponse of(
            String nickname,
            int rank,
            Submission submission,
            int targetCharCount,
            int totalWords
    ) {
        int charV = Math.max(0, submission.correctCharCount());
        int charCapped = targetCharCount > 0 ? Math.min(targetCharCount, charV) : charV;
        int mw = Math.max(0, submission.matchedWordCount());
        int mwCapped = totalWords > 0 ? Math.min(totalWords, mw) : mw;
        return TypingEndResponse.builder()
                .nickname(nickname)
                .rank(rank)
                .score(submission.score())
                .elapsedMs(submission.elapsedMs())
                .accuracy(submission.accuracy())
                .combo(submission.combo())
                .correctCharCount(charCapped)
                .matchedWordCount(mwCapped)
                .build();
    }
}
