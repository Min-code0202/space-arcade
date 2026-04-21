package com.ssafy.be.domain.carrotraid.dto.request;

public record ScoreUpdateMinigamePayload(
        int score,
        int combo,
        String sentAt
) {
}
