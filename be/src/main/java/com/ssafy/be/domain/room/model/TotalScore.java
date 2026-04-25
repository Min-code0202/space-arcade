package com.ssafy.be.domain.room.model;

import lombok.Builder;

@Builder
public record TotalScore(
        Long userId,
        double score
) {
    public static TotalScore of(Long userId, double score) {
        return TotalScore.builder()
                .userId(userId)
                .score(score)
                .build();
    }
}
