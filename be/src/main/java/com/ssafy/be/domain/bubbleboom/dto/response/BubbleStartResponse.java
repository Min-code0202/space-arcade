package com.ssafy.be.domain.bubbleboom.dto.response;

import com.ssafy.be.domain.game.dto.response.TimerDto;
import lombok.Builder;

@Builder
public record BubbleStartResponse(
        int participantCount,
        TimerDto timer
) {
    public static BubbleStartResponse of(int participantCount, TimerDto timer) {
        return BubbleStartResponse.builder()
                .participantCount(participantCount)
                .timer(timer)
                .build();
    }
}
