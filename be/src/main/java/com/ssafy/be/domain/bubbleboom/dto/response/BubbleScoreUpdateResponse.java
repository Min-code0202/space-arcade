package com.ssafy.be.domain.bubbleboom.dto.response;

import lombok.Builder;

@Builder
public record BubbleScoreUpdateResponse(
        Long userId,
        String nickname,
        long currentScore,
        int rank
) {
    public static BubbleScoreUpdateResponse of(Long userId, String nickname, long currentScore, int rank) {
        return BubbleScoreUpdateResponse.builder()
                .userId(userId)
                .nickname(nickname)
                .currentScore(currentScore)
                .rank(rank)
                .build();
    }
}
