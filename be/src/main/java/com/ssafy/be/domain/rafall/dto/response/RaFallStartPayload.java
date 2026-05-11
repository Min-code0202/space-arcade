package com.ssafy.be.domain.rafall.dto.response;

import com.ssafy.be.domain.rafall.model.RaFallMatch;
import lombok.Builder;

@Builder
public record RaFallStartPayload(
        String matchId,
        long serverNow,
        long scheduledStartAt,
        long seed
) {
    public static RaFallStartPayload from(RaFallMatch match) {
        return RaFallStartPayload.builder()
                .matchId(match.matchId())
                .serverNow(match.serverNow().toEpochMilli())
                .scheduledStartAt(match.scheduledStartAt().toEpochMilli())
                .seed(match.seed())
                .build();
    }
}
