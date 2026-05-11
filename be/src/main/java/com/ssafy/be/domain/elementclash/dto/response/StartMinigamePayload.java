package com.ssafy.be.domain.elementclash.dto.response;

import com.ssafy.be.domain.elementclash.model.ElementClashMatch;
import lombok.Builder;

@Builder
public record StartMinigamePayload(
        String matchId,
        String serverNow,
        String scheduledStartAt,
        int seed,
        int durationMs
) {
    public static StartMinigamePayload from(ElementClashMatch match) {
        return StartMinigamePayload.builder()
                .matchId(match.matchId())
                .serverNow(match.serverNow().toString())
                .scheduledStartAt(match.scheduledStartAt().toString())
                .seed(match.seed())
                .durationMs(match.durationMs())
                .build();
    }
}
