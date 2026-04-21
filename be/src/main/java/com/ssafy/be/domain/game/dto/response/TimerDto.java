package com.ssafy.be.domain.game.dto.response;

import lombok.Builder;

import java.time.LocalDateTime;

@Builder
public record TimerDto(
        int durationSeconds,
        LocalDateTime serverNow,
        LocalDateTime serverStartedAt
) {
    public static TimerDto of(int durationSeconds, LocalDateTime serverNow, LocalDateTime serverStartedAt) {
        return TimerDto.builder()
                .durationSeconds(durationSeconds)
                .serverNow(serverNow)
                .serverStartedAt(serverStartedAt)
                .build();
    }
}
