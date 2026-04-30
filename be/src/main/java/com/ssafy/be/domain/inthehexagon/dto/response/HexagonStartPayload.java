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
        return HexagonStartPayload.builder()
                .matchId(match.matchId())
                .serverNow(match.serverNow().toEpochMilli())
                .scheduledStartAt(match.scheduledStartAt().toEpochMilli())
                .seed(match.seed())
                .build();
    }
}
