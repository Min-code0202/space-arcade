package com.ssafy.be.domain.mztyping.dto.request;

import lombok.Builder;

import java.util.List;

@Builder
public record TypingSubmitRequest(
        int score,
        double accuracy,
        long elapsedMs,
        int combo,
        /** 클라이언트 집계(단어당 위치 일치 글자 수 합). results 비어 있을 때만 서버가 참고. */
        int correctCharCount,
        List<WordResult> results
) {
    public TypingSubmitRequest {
        results = results != null ? List.copyOf(results) : List.of();
    }
}
