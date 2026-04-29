package com.ssafy.be.domain.bubbleboom.dto.response;

import lombok.Builder;

@Builder
public record BubbleParticipantResponse(
        Long userId,
        String nickname,
        long score,
        int rank
) {
    public static BubbleParticipantResponse of(Long userId, String nickname, long score, int rank) {
        return BubbleParticipantResponse.builder()
                .userId(userId)
                .nickname(nickname)
                .score(score)
                .rank(rank)
                .build();
    }
}
