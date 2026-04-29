package com.ssafy.be.domain.bubbleboom.dto.response;

import lombok.Builder;

@Builder
public record BubbleEndResponse(
        int finalScore,
        int maxCombo,
        boolean cleared
) {
    public static BubbleEndResponse of(int finalScore, int maxCombo, boolean cleared) {
        return BubbleEndResponse.builder()
                .finalScore(finalScore)
                .maxCombo(maxCombo)
                .cleared(cleared)
                .build();
    }
}
