package com.ssafy.be.domain.inthehexagon.dto.request;

public record HexagonScoreUpdatePayload(
        int score,
        int combo,
        String sentAt
) {
}
