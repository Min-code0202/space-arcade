package com.ssafy.be.domain.mztyping.dto.request;

import lombok.Builder;

@Builder
public record WordResult(
        String original,
        String typed,
        long elapsedMs
) {
}
