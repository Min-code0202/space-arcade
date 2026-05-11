package com.ssafy.be.domain.rafall.dto.response;

import lombok.Builder;

import java.util.List;

@Builder
public record RaFallRankMinigamePayload(
        int rank,
        int score,
        List<RaFallParticipantResponse> participants
) {
}
