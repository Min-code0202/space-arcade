package com.ssafy.be.domain.dashdash.dto.request;

public record DashScoreUpdatePayload(
        int score,
        int combo,
        String sentAt
) {
}
