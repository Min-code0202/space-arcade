package com.ssafy.be.domain.bubbleboom.dto.request;

import lombok.Builder;

@Builder
public record BubbleScoreUpdateRequest(
        int delta
) {
}
