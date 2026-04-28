package com.ssafy.be.domain.mirrortyping.dto.response;

import com.ssafy.be.domain.game.dto.response.TimerDto;
import lombok.Builder;

@Builder
public record MirrorStartResponse(
        int participantCount,
        TimerDto timer
) {
    public static MirrorStartResponse of(int participantCount, TimerDto timer) {
        return MirrorStartResponse.builder()
                .participantCount(participantCount)
                .timer(timer)
                .build();
    }
}
