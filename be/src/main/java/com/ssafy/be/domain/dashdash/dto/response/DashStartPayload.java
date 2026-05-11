package com.ssafy.be.domain.dashdash.dto.response;

import com.ssafy.be.domain.dashdash.model.DashMatch;
import lombok.Builder;

@Builder
public record DashStartPayload(
        String matchId,
        long serverNow,
        long scheduledStartAt,
        int seed
) {
    public static DashStartPayload from(DashMatch match) {
        // serverNow는 송신 직전 현재 시각 — FE clockOffset 계산용.
        return DashStartPayload.builder()
                .matchId(match.matchId())
                .serverNow(System.currentTimeMillis())
                .scheduledStartAt(match.scheduledStartAt().toEpochMilli())
                .seed(match.seed())
                .build();
    }
}
