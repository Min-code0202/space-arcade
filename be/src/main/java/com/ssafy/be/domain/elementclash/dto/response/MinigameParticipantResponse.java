package com.ssafy.be.domain.elementclash.dto.response;

import lombok.Builder;

@Builder
public record MinigameParticipantResponse(
        String nickname,
        String rank,
        int score
) {
    public static MinigameParticipantResponse of(String nickname, int rank, int score) {
        return MinigameParticipantResponse.builder()
                .nickname(nickname)
                .rank(String.valueOf(rank))
                .score(score)
                .build();
    }
}
