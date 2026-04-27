package com.ssafy.be.domain.inthehexagon.dto.response;

import com.ssafy.be.domain.inthehexagon.model.HexagonMatch;
import lombok.Builder;

@Builder
public record HexagonStartPayload(
        String matchId,
        String serverNow,
        String scheduledStartAt,
        int seed
) {
    public static HexagonStartPayload from(HexagonMatch match) {
        return HexagonStartPayload.builder()
                .matchId(match.matchId())
                .serverNow(match.serverNow().toString())
                .scheduledStartAt(match.scheduledStartAt().toString())
                .seed(match.seed())
                .build();
    }
}
