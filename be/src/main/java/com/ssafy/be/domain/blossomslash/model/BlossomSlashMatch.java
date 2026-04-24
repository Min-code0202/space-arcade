package com.ssafy.be.domain.blossomslash.model;

import lombok.Builder;

import java.time.Instant;

@Builder
public record BlossomSlashMatch(
        String roomId,
        boolean finalRankingPublished,
        Instant finalRankingPublishedAt
) {
    public static BlossomSlashMatch create(String roomId) {
        return BlossomSlashMatch.builder()
                .roomId(roomId)
                .finalRankingPublished(false)
                .build();
    }

    public BlossomSlashMatch publishFinalRanking(Instant publishedAt) {
        return BlossomSlashMatch.builder()
                .roomId(roomId)
                .finalRankingPublished(true)
                .finalRankingPublishedAt(publishedAt)
                .build();
    }
}
