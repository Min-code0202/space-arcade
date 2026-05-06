package com.ssafy.be.domain.rafall.dto.response;

import lombok.Builder;

@Builder
public record RaFallParticipantResponse(
        String nickname,
        int score,
        int rank
) {
}
