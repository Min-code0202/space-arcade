package com.ssafy.be.domain.elementclash.model;

import lombok.Builder;

import java.time.Instant;

@Builder
public record ElementClashMatch(
        String matchId,
        String roomId,
        Instant serverNow,
        Instant scheduledStartAt,
        int seed,
        int durationMs,
        boolean finalRankingPublished,
        Instant finalRankingPublishedAt
) {
    /**
     * 60초 단일 페이즈 매치-3 게임. CARROT의 phase1/transition/phase2 분리 구조 대신
     * durationMs 단일 필드만 사용해 FE의 useGame 타이머와 1:1 대응시킨다.
     */
    public static ElementClashMatch create(String roomId, Instant now, Instant scheduledStartAt, int seed) {
        return ElementClashMatch.builder()
                .matchId(roomId)
                .roomId(roomId)
                .serverNow(now)
                .scheduledStartAt(scheduledStartAt)
                .seed(seed)
                .durationMs(60_000)
                .finalRankingPublished(false)
                .build();
    }

    public ElementClashMatch publishFinalRanking(Instant publishedAt) {
        return ElementClashMatch.builder()
                .matchId(matchId)
                .roomId(roomId)
                .serverNow(serverNow)
                .scheduledStartAt(scheduledStartAt)
                .seed(seed)
                .durationMs(durationMs)
                .finalRankingPublished(true)
                .finalRankingPublishedAt(publishedAt)
                .build();
    }
}
