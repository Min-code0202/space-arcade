package com.ssafy.be.domain.bubbleboom.dto.request;

import lombok.Builder;

@Builder
public record BubbleEndMinigameRequest(
        int finalScore,
        int maxCombo,
        boolean cleared
) {
}
