package com.ssafy.be.domain.mztyping.dto.request;

import lombok.Builder;

import java.util.List;

@Builder
public record TypingSubmitRequest(
        int score,
        double accuracy,
        long elapsedMs,
        int combo,
        List<WordResult> results
) {
    public TypingSubmitRequest {
        results = results != null ? List.copyOf(results) : List.of();
    }
}
