package com.ssafy.be.domain.blossomslash.dto.response;

import com.ssafy.be.domain.blossomslash.model.BlossomSlashMatch;
import lombok.Builder;

@Builder
public record BlossomStartPayload(
        String matchId,
        long serverNow,
        long scheduledStartAt
) {
    public static BlossomStartPayload from(BlossomSlashMatch match) {
        return BlossomStartPayload.builder()
                .matchId(match.matchId())
                .serverNow(match.serverNow().toEpochMilli())
                .scheduledStartAt(match.scheduledStartAt().toEpochMilli())
                .build();
    }
}
