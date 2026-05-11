package com.ssafy.be.domain.mirrortyping.model;

import lombok.Builder;

import java.time.LocalDateTime;

@Builder
public record MirrorTypingSession(
        int participantCount,
        int timeLimitSec,
        LocalDateTime startedAt,
        long scheduledStartAtMs
) {
    public static MirrorTypingSession of(
            int participantCount,
            int timeLimitSec,
            LocalDateTime startedAt,
            long scheduledStartAtMs
    ) {
        return MirrorTypingSession.builder()
                .participantCount(participantCount)
                .timeLimitSec(timeLimitSec)
                .startedAt(startedAt)
                .scheduledStartAtMs(scheduledStartAtMs)
                .build();
    }
}
