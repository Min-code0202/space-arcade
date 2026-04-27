package com.ssafy.be.domain.room.model;

import com.ssafy.be.domain.room.model.type.ParticipantStatus;
import lombok.Builder;

@Builder
public record Participant(
        Long userId,
        ParticipantStatus status
) {
    public static Participant create(Long userId) {
        return Participant.builder()
                .userId(userId)
                .status(ParticipantStatus.JOINED)
                .build();
    }
}
