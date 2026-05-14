package com.ssafy.be.domain.blossomslash.dto.response;

import lombok.Builder;

import java.util.List;

/**
 * PRIVATE per-user — 각 user에게 본인 정보(rank/score/floor/lastSuccessAt) +
 * 공유 top5 (본인이 6위 이상이면 본인 row 추가) 형태.
 *
 * 100명 매치 시 BROADCAST 대비 ~17배 효율 (FROG_HOP/CARROT 패턴 통일).
 */
@Builder
public record BlossomRankingUpdatePayload(
        int rank,
        int score,
        int floor,
        long lastSuccessAt,
        List<BlossomParticipantResponse> participants,
        String updatedAt
) {
}
