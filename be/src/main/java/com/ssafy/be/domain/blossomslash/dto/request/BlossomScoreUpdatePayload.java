package com.ssafy.be.domain.blossomslash.dto.request;

public record BlossomScoreUpdatePayload(
        int score,
        int floor,
        long lastSuccessAt
) {
}
