package com.ssafy.be.domain.blossomslash.dto.response;

import lombok.Builder;

import java.util.List;

@Builder
public record RankMinigamePayload(
        int rank,
        int score,
        List<BlossomParticipantResponse> participants
) {
}
