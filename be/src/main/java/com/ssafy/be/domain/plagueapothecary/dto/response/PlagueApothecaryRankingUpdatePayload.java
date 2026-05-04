package com.ssafy.be.domain.plagueapothecary.dto.response;

import lombok.Builder;

import java.util.List;

@Builder
public record PlagueApothecaryRankingUpdatePayload(
        List<PlagueApothecaryParticipantResponse> participants,
        String updatedAt
) {
}
