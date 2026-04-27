package com.ssafy.be.domain.inthehexagon.model;

import lombok.Builder;

import java.time.Instant;

@Builder
public record HexagonMatch(
        String matchId,
        String roomId,
        Instant serverNow,
        Instant scheduledStartAt,
        int seed,
        boolean finalRankingPublished,
        Instant finalRankingPublishedAt
) {
    public static HexagonMatch create(String roomId, Instant now, Instant scheduledStartAt, int seed) {
        return HexagonMatch.builder()
                .matchId(roomId)
                .roomId(roomId)
                .serverNow(now)
                .scheduledStartAt(scheduledStartAt)
                .seed(seed)
                .finalRankingPublished(false)
                .build();
    }

    public HexagonMatch publishFinalRanking(Instant publishedAt) {
        return HexagonMatch.builder()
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
