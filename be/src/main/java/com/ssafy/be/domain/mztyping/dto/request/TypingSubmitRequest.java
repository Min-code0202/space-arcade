package com.ssafy.be.domain.mztyping.dto.request;

import lombok.Builder;


@Builder
public record TypingSubmitRequest(
        String text
) {
}
