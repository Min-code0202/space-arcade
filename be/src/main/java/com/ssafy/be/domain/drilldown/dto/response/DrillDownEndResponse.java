package com.ssafy.be.domain.drilldown.dto.response;

import java.util.List;

/**
 * DRILL_DOWN_END broadcast payload.
 *   /topic/room/{roomId}
 *
 * 라운드 종료 시 1회. 점수는 RoomTotalScoreRepository에 누적되어 다음 게임/최종 랭킹에 반영됨.
 */
public record DrillDownEndResponse(
        List<RankEntry> rankings,
        long endedAt
) {
    public record RankEntry(
            Long userId,
            String nickname,
            int finalDepth,
            int rank,
            int score
    ) {}
}
