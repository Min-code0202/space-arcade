package com.ssafy.be.domain.mirrortyping.dto.response;

import lombok.Builder;

@Builder
public record MirrorEndResponse(
        int finalScore,
        int maxCombo,
        int perfectCount,
        int round1Score,
        int round2Score,
        int round3Score
) {
    public static MirrorEndResponse of(
            int finalScore,
            int maxCombo,
            int perfectCount,
            int round1Score,
            int round2Score,
            int round3Score
    ) {
        return MirrorEndResponse.builder()
                .finalScore(finalScore)
                .maxCombo(maxCombo)
                .perfectCount(perfectCount)
                .round1Score(round1Score)
                .round2Score(round2Score)
                .round3Score(round3Score)
                .build();
    }
}
