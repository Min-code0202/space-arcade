package com.ssafy.be.domain.bubbleboom.dto.response;

import lombok.Builder;

@Builder
public record BubbleStartResponse(
        String matchId,
        long serverNow,
        long scheduledStartAt,
        int durationSeconds,
        int participantCount
) {
    public static BubbleStartResponse of(
            String matchId,
            long serverNow,
            long scheduledStartAt,
            int durationSeconds,
            int participantCount
    ) {
        return BubbleStartResponse.builder()
                .matchId(matchId)
                .serverNow(serverNow)
                .scheduledStartAt(scheduledStartAt)
                .durationSeconds(durationSeconds)
                .participantCount(participantCount)
                .build();
    }
}
