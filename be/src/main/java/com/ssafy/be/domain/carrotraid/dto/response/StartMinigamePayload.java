package com.ssafy.be.domain.carrotraid.dto.response;

import com.ssafy.be.domain.carrotraid.model.CarrotRaidMatch;
import lombok.Builder;

@Builder
public record StartMinigamePayload(
        String matchId,
        String serverNow,
        String scheduledStartAt,
        int seed,
        int readyDurationMs,
        int phase1DurationMs,
        int transitionDurationMs,
        int phase2DurationMs
) {
    public static StartMinigamePayload from(CarrotRaidMatch match) {
        return StartMinigamePayload.builder()
                .matchId(match.matchId())
                .serverNow(match.serverNow().toString())
                .scheduledStartAt(match.scheduledStartAt().toString())
                .seed(match.seed())
                .readyDurationMs(match.readyDurationMs())
                .phase1DurationMs(match.phase1DurationMs())
                .transitionDurationMs(match.transitionDurationMs())
                .phase2DurationMs(match.phase2DurationMs())
                .build();
    }
}
