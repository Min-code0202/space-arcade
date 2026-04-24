package com.ssafy.be.domain.blossomslash.dto.response;

import lombok.Builder;

import java.util.List;

@Builder
public record BlossomRankingUpdatePayload(
        List<BlossomParticipantResponse> participants,
        String updatedAt
) {
}
