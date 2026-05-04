package com.ssafy.be.domain.plagueapothecary.dto.response;

import lombok.Builder;

import java.util.List;

@Builder
public record PlagueApothecaryRankMinigamePayload(
        int rank,
        int score,
        List<PlagueApothecaryParticipantResponse> participants
) {
}
