package com.ssafy.be.domain.drawing.dto.response;

import lombok.Builder;

import java.util.List;

/**
 * DRAWING_ROUND_RANK: 한 라운드 종료 시 broadcast되는 랭킹.
 * leaderboard는 totalScore 내림차순으로 1224 ranking 적용.
 */
@Builder
public record DrawingRoundRankBroadcast(
        int roundNumber,
        List<DrawingRoundRankEntry> leaderboard
) {
    public static DrawingRoundRankBroadcast of(int roundNumber, List<DrawingRoundRankEntry> leaderboard) {
        return DrawingRoundRankBroadcast.builder()
                .roundNumber(roundNumber)
                .leaderboard(List.copyOf(leaderboard))
                .build();
    }
}
