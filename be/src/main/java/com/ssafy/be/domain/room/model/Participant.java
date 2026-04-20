package com.ssafy.be.domain.room.model;

import com.ssafy.be.domain.room.model.type.ParticipantStatus;
import lombok.Builder;

@Builder
public record Participant(
        Long userId,
        ParticipantStatus status,
        double score,
        int grade
) {
    public static Participant create(Long userId) {
        return Participant.builder()
                .userId(userId)
                .status(ParticipantStatus.JOINED)
                .score(0)
                .grade(0)
                .build();
    }
}
