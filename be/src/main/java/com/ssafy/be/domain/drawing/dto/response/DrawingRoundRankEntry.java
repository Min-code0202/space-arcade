package com.ssafy.be.domain.drawing.dto.response;

import lombok.Builder;

/**
 * 라운드 랭킹 한 행.
 * - roundScore: 이번 라운드 점수 (0~100)
 * - totalScore: 현재 라운드 기준 누적 점수 (이번 라운드까지 합)
 */
@Builder
public record DrawingRoundRankEntry(
        String nickname,
        int rank,
        int roundScore,
        int totalScore
) {
    public static DrawingRoundRankEntry of(String nickname, int rank, int roundScore, int totalScore) {
        return DrawingRoundRankEntry.builder()
                .nickname(nickname)
                .rank(rank)
                .roundScore(roundScore)
                .totalScore(totalScore)
                .build();
    }
}
