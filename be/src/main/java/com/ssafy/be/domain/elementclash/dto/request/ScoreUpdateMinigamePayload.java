package com.ssafy.be.domain.elementclash.dto.request;

public record ScoreUpdateMinigamePayload(
        int score,
        int combo,
        String sentAt
) {
}
