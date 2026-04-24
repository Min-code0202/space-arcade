package com.ssafy.be.domain.blossomslash.dto.response;

import lombok.Builder;

@Builder
public record BlossomParticipantResponse(
        String nickname,
        int score,
        int floor,
        long lastSuccessAt,
        int rank
) {
}
