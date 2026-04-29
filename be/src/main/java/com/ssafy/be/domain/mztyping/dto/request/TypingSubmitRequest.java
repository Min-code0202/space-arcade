package com.ssafy.be.domain.mztyping.dto.request;

import lombok.Builder;

import java.util.List;

@Builder
public record TypingSubmitRequest(
        List<WordResult> results
) {
}
