package com.ssafy.be.domain.elementclash.dto.response;

import lombok.Builder;

import java.util.List;

@Builder
public record MinigameRankingPayload(
        String rank,
        String score,
        List<MinigameParticipantResponse> participants
) {
}
