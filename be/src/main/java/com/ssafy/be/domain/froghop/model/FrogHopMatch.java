package com.ssafy.be.domain.froghop.model;

import lombok.Builder;

import java.time.Instant;

@Builder
public record FrogHopMatch(
        String matchId,
        String roomId,
        Instant serverNow,
        Instant scheduledStartAt,
        int seed,
        boolean finalRankingPublished,
        Instant finalRankingPublishedAt
) {
    public static FrogHopMatch create(String roomId, Instant now, Instant scheduledStartAt, int seed) {
        return FrogHopMatch.builder()
                .matchId(roomId)
                .roomId(roomId)
                .serverNow(now)
                .scheduledStartAt(scheduledStartAt)
                .seed(seed)
                .finalRankingPublished(false)
                .build();
    }

    public FrogHopMatch publishFinalRanking(Instant publishedAt) {
        return FrogHopMatch.builder()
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
