package com.ssafy.be.domain.mirrortyping.dto.response;

import lombok.Builder;

@Builder
public record MirrorScoreUpdateResponse(
        Long userId,
        String nickname,
        long currentScore,
        int rank
) {
    public static MirrorScoreUpdateResponse of(Long userId, String nickname, long currentScore, int rank) {
        return MirrorScoreUpdateResponse.builder()
                .userId(userId)
                .nickname(nickname)
                .currentScore(currentScore)
                .rank(rank)
                .build();
    }
}
