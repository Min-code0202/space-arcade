package com.ssafy.be.domain.mirrortyping.dto.request;

import lombok.Builder;

@Builder
public record MirrorEndMinigameRequest(
        int finalScore,
        int maxCombo,
        int perfectCount,
        int round1Score,
        int round2Score,
        int round3Score
) {
}
