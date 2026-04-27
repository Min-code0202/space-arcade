package com.ssafy.be.domain.mirrortyping.dto.request;

import lombok.Builder;

@Builder
public record MirrorScoreUpdateRequest(
        int delta
) {
}
