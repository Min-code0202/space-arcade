package com.ssafy.be.domain.rafall.dto.response;

import lombok.Builder;

import java.util.List;

@Builder
public record RaFallRankingUpdatePayload(
        List<RaFallParticipantResponse> participants,
        String updatedAt
) {
}
