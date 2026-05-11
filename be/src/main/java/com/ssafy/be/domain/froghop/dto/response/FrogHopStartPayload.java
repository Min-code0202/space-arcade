package com.ssafy.be.domain.froghop.dto.response;

import com.ssafy.be.domain.froghop.model.FrogHopMatch;
import lombok.Builder;

@Builder
public record FrogHopStartPayload(
        String matchId,
        long serverNow,
        long scheduledStartAt,
        int seed
) {
    public static FrogHopStartPayload from(FrogHopMatch match) {
        return FrogHopStartPayload.builder()
                .matchId(match.matchId())
                .serverNow(System.currentTimeMillis())
                .scheduledStartAt(match.scheduledStartAt().toEpochMilli())
                .seed(match.seed())
                .build();
    }
}
