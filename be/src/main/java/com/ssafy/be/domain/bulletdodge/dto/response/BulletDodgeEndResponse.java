package com.ssafy.be.domain.bulletdodge.dto.response;

import java.util.List;

/**
 * BULLET_DODGE_END broadcast payload.
 *   /topic/room/{roomId}
 *
 * 라운드 종료 시 1회. 점수는 RoomTotalScoreRepository에 누적되어 다음 게임/최종 랭킹에 반영됨.
 */
public record BulletDodgeEndResponse(
        List<RankEntry> rankings,
        long endedAt
) {
    public record RankEntry(
            Long userId,
            String nickname,
            double survivalTimeSec,
            int rank,
            int score,
            boolean cleared
    ) {}
}
