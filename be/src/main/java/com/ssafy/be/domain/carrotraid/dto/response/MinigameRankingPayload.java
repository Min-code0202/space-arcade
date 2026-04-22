package com.ssafy.be.domain.carrotraid.dto.response;

import lombok.Builder;

import java.util.List;

@Builder
public record MinigameRankingPayload(
        String rank,
        String score,
        List<MinigameParticipantResponse> participants
) {
}
