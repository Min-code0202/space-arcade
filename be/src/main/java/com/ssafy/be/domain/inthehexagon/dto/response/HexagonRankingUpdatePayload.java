package com.ssafy.be.domain.inthehexagon.dto.response;

import lombok.Builder;

import java.util.List;

@Builder
public record HexagonRankingUpdatePayload(
        String rank,
        String score,
        List<HexagonParticipantResponse> participants,
        String updatedAt
) {
}
