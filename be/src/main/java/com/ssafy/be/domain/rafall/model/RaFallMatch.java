package com.ssafy.be.domain.rafall.model;

import lombok.Builder;

import java.time.Instant;

/**
 * 약병 합 = TARGET dram 게임의 매치 정보. seed는 Match 생성 시 1회 결정 → 모든 플레이어 동일.
 * (FE는 seed로 그리드 + 페이즈별 TARGET 시퀀스를 결정론적으로 재생성한다.)
 */
@Builder
public record RaFallMatch(
        String matchId,
        String roomId,
        Instant serverNow,
        Instant scheduledStartAt,
        long seed,
        boolean finalRankingPublished,
        Instant finalRankingPublishedAt
) {
    public static RaFallMatch create(String roomId, Instant now, Instant scheduledStartAt, long seed) {
        return RaFallMatch.builder()
                .matchId(roomId)
                .roomId(roomId)
                .serverNow(now)
                .scheduledStartAt(scheduledStartAt)
                .seed(seed)
                .finalRankingPublished(false)
                .build();
    }

    public RaFallMatch publishFinalRanking(Instant publishedAt) {
        return RaFallMatch.builder()
                .matchId(matchId)
                .roomId(roomId)
                .serverNow(serverNow)
                .scheduledStartAt(scheduledStartAt)
                .seed(seed)
                .finalRankingPublished(true)
                .finalRankingPublishedAt(publishedAt)
                .build();
    }
}
