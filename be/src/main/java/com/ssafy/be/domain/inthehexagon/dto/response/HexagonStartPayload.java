package com.ssafy.be.domain.inthehexagon.dto.response;

import com.ssafy.be.domain.inthehexagon.model.HexagonMatch;
import lombok.Builder;

@Builder
public record HexagonStartPayload(
        String matchId,
        long serverNow,
        long scheduledStartAt,
        int seed
) {
    public static HexagonStartPayload from(HexagonMatch match) {
        // serverNow는 송신 직전 현재 시각 — FE clockOffset 계산용.
        return HexagonStartPayload.builder()
                .matchId(match.matchId())
                .serverNow(System.currentTimeMillis())
                .scheduledStartAt(match.scheduledStartAt().toEpochMilli())
                .seed(match.seed())
                .build();
    }
}
