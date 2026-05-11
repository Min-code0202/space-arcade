package com.ssafy.be.domain.bubbleboom.model;

import lombok.Builder;

import java.time.LocalDateTime;

@Builder
public record BubbleBoomSession(
        int participantCount,
        int timeLimitSec,
        LocalDateTime startedAt,
        long scheduledStartAtMs
) {
    public static BubbleBoomSession of(
            int participantCount,
            int timeLimitSec,
            LocalDateTime startedAt,
            long scheduledStartAtMs
    ) {
        return BubbleBoomSession.builder()
                .participantCount(participantCount)
                .timeLimitSec(timeLimitSec)
                .startedAt(startedAt)
                .scheduledStartAtMs(scheduledStartAtMs)
                .build();
    }
}
