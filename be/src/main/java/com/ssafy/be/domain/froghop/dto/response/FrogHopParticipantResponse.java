package com.ssafy.be.domain.froghop.dto.response;

import lombok.Builder;

@Builder
public record FrogHopParticipantResponse(
        String nickname,
        int rank,
        int score
) {
    public static FrogHopParticipantResponse of(String nickname, int rank, int score) {
        return FrogHopParticipantResponse.builder()
                .nickname(nickname)
                .rank(rank)
                .score(score)
                .build();
    }
}
