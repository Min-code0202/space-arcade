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
        boolean started,
        boolean finalRankingPublished,
        Instant finalRankingPublishedAt
) {
    public static FrogHopMatch create(String roomId, Instant now, int seed) {
        return FrogHopMatch.builder()
                .matchId(roomId)
                .roomId(roomId)
                .serverNow(now)
                .seed(seed)
                .started(false)
                .finalRankingPublished(false)
                .build();
    }

    public FrogHopMatch markStarted(Instant scheduledStartAt) {
        return FrogHopMatch.builder()
                .matchId(matchId)
                .roomId(roomId)
                .serverNow(serverNow)
                .scheduledStartAt(scheduledStartAt)
                .seed(seed)
                .started(true)
                .finalRankingPublished(finalRankingPublished)
                .finalRankingPublishedAt(finalRankingPublishedAt)
                .build();
    }

    public FrogHopMatch publishFinalRanking(Instant publishedAt) {
        return FrogHopMatch.builder()
                .matchId(matchId)
                .roomId(roomId)
                .serverNow(serverNow)
                .scheduledStartAt(scheduledStartAt)
                .seed(seed)
                .started(started)
                .finalRankingPublished(true)
                .finalRankingPublishedAt(publishedAt)
                .build();
    }
}
