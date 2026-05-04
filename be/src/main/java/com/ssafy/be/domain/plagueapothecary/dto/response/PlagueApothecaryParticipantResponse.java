package com.ssafy.be.domain.plagueapothecary.dto.response;

import lombok.Builder;

@Builder
public record PlagueApothecaryParticipantResponse(
        String nickname,
        int score,
        int rank
) {
}
