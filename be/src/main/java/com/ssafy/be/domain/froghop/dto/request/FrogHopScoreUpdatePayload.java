package com.ssafy.be.domain.froghop.dto.request;

public record FrogHopScoreUpdatePayload(
        int score,
        int bestScore,
        int row
) {
}
