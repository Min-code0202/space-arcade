package com.ssafy.be.domain.dashdash.model;

import lombok.Builder;

import java.time.Instant;

@Builder
public record DashMatch(
        String matchId,
        String roomId,
        Instant serverNow,
        Instant scheduledStartAt,
        int seed,
        boolean finalRankingPublished,
        Instant finalRankingPublishedAt
) {
    public static DashMatch create(String roomId, Instant now, Instant scheduledStartAt, int seed) {
        return DashMatch.builder()
                .matchId(roomId)
                .roomId(roomId)
                .serverNow(now)
                .scheduledStartAt(scheduledStartAt)
                .seed(seed)
                .finalRankingPublished(false)
                .build();
    }

    public DashMatch publishFinalRanking(Instant publishedAt) {
        return DashMatch.builder()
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
