package com.ssafy.be.domain.carrotraid.model;

import lombok.Builder;

import java.time.Instant;

@Builder
public record CarrotRaidMatch(
        String matchId,
        String roomId,
        Instant serverNow,
        Instant scheduledStartAt,
        int seed,
        int readyDurationMs,
        int phase1DurationMs,
        int transitionDurationMs,
        int phase2DurationMs,
        boolean finalRankingPublished,
        Instant finalRankingPublishedAt
) {
    public static CarrotRaidMatch create(String roomId, Instant now, Instant scheduledStartAt, int seed) {
        return CarrotRaidMatch.builder()
                .matchId(roomId)
                .roomId(roomId)
                .serverNow(now)
                .scheduledStartAt(scheduledStartAt)
                .seed(seed)
                .readyDurationMs(6000)
                .phase1DurationMs(25000)
                .transitionDurationMs(6000)
                .phase2DurationMs(25000)
                .finalRankingPublished(false)
                .build();
    }

    public CarrotRaidMatch publishFinalRanking(Instant publishedAt) {
        return CarrotRaidMatch.builder()
                .matchId(matchId)
                .roomId(roomId)
                .serverNow(serverNow)
                .scheduledStartAt(scheduledStartAt)
                .seed(seed)
                .readyDurationMs(readyDurationMs)
                .phase1DurationMs(phase1DurationMs)
                .transitionDurationMs(transitionDurationMs)
                .phase2DurationMs(phase2DurationMs)
                .finalRankingPublished(true)
                .finalRankingPublishedAt(publishedAt)
                .build();
    }
}
