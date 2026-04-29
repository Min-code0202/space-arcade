package com.ssafy.be.domain.blossomslash.model;

import lombok.Builder;

import java.time.Instant;

@Builder
public record BlossomSlashMatch(
        String matchId,
        String roomId,
        Instant serverNow,
        Instant scheduledStartAt,
        boolean finalRankingPublished,
        Instant finalRankingPublishedAt
) {
    public static BlossomSlashMatch create(String roomId, Instant now, Instant scheduledStartAt) {
        return BlossomSlashMatch.builder()
                .matchId(roomId)
                .roomId(roomId)
                .serverNow(now)
                .scheduledStartAt(scheduledStartAt)
                .finalRankingPublished(false)
                .build();
    }

    public BlossomSlashMatch publishFinalRanking(Instant publishedAt) {
        return BlossomSlashMatch.builder()
                .matchId(matchId)
                .roomId(roomId)
                .serverNow(serverNow)
                .scheduledStartAt(scheduledStartAt)
                .finalRankingPublished(true)
                .finalRankingPublishedAt(publishedAt)
                .build();
    }
}
