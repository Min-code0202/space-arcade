package com.ssafy.be.domain.dashdash.dto.response;

import lombok.Builder;

import java.util.List;

@Builder
public record DashRankingUpdatePayload(
        String rank,
        String score,
        List<DashParticipantResponse> participants,
        String updatedAt
) {
}
