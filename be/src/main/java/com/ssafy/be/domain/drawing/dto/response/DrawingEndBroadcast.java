package com.ssafy.be.domain.drawing.dto.response;

import lombok.Builder;

import java.util.List;

/**
 * DRAWING_END: 게임(5라운드) 전체 종료 후 자체 누적 랭킹 broadcast.
 * 셸의 GAME_INTERMEDIATE_RANK (전체 미니게임 누적)와는 별개 — 이건 Draw-AI 게임 안의 5라운드 합산.
 *
 * leaderboard 형식은 라운드별 broadcast와 동일 (DrawingRoundRankEntry).
 * 단, 마지막 라운드 시점이므로 roundScore는 마지막 라운드 점수, totalScore는 5라운드 합.
 */
@Builder
public record DrawingEndBroadcast(
        List<DrawingRoundRankEntry> leaderboard
) {
    public static DrawingEndBroadcast of(List<DrawingRoundRankEntry> leaderboard) {
        return DrawingEndBroadcast.builder()
                .leaderboard(List.copyOf(leaderboard))
                .build();
    }
}
