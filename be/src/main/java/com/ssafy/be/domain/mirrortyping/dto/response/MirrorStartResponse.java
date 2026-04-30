package com.ssafy.be.domain.mirrortyping.dto.response;

import lombok.Builder;

@Builder
public record MirrorStartResponse(
        String matchId,
        long serverNow,
        long scheduledStartAt,
        int durationSeconds,
        int participantCount
) {
    public static MirrorStartResponse of(
            String matchId,
            long serverNow,
            long scheduledStartAt,
            int durationSeconds,
            int participantCount
    ) {
        return MirrorStartResponse.builder()
                .matchId(matchId)
                .serverNow(serverNow)
                .scheduledStartAt(scheduledStartAt)
                .durationSeconds(durationSeconds)
                .participantCount(participantCount)
                .build();
    }
}
