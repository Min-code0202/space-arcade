package com.ssafy.be.domain.carrotraid.dto.response;

import com.ssafy.be.domain.carrotraid.model.CarrotRaidMatch;
import lombok.Builder;

import java.time.Instant;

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
        // serverNow는 메시지 송신 직전 BE 현재 시각 — FE clockOffset 계산에 사용된다.
        // 이전엔 match.serverNow() (생성 시각)를 그대로 보내 재합류 시 FE가 과거 시각 기준
        // offset을 계산해 ready phase가 잘못 표시되던 버그가 있었음.
        return StartMinigamePayload.builder()
                .matchId(match.matchId())
                .serverNow(Instant.now().toString())
                .scheduledStartAt(match.scheduledStartAt().toString())
                .seed(match.seed())
                .readyDurationMs(match.readyDurationMs())
                .phase1DurationMs(match.phase1DurationMs())
                .transitionDurationMs(match.transitionDurationMs())
                .phase2DurationMs(match.phase2DurationMs())
                .build();
    }
}
