package com.ssafy.be.domain.dashdash.dto.response;

import com.ssafy.be.domain.dashdash.model.DashMatch;
import lombok.Builder;

@Builder
public record DashStartPayload(
        String matchId,
        String serverNow,
        String scheduledStartAt,
        int seed
) {
    public static DashStartPayload from(DashMatch match) {
        return DashStartPayload.builder()
                .matchId(match.matchId())
                .serverNow(match.serverNow().toString())
                .scheduledStartAt(match.scheduledStartAt().toString())
                .seed(match.seed())
                .build();
    }
}
