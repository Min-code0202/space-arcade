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
        return DashStartPayload.builder()
                .matchId(match.matchId())
                .serverNow(match.serverNow().toEpochMilli())
                .scheduledStartAt(match.scheduledStartAt().toEpochMilli())
                .seed(match.seed())
                .build();
    }
}
