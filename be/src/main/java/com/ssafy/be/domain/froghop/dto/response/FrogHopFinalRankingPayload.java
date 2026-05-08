package com.ssafy.be.domain.froghop.dto.response;

import lombok.Builder;

import java.util.List;

@Builder
public record FrogHopFinalRankingPayload(
        List<FrogHopParticipantResponse> rankings
) {
}
