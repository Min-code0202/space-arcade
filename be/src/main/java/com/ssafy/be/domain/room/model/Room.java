package com.ssafy.be.domain.room.model;

import com.ssafy.be.domain.room.model.type.RoomStatus;
import lombok.Builder;

import java.time.LocalDateTime;

@Builder
public record Room(
        String roomId,
        Long hostId,
        String title,
        int gameCount,
        int currentGameIndex,
        RoomStatus status,
        int participantCount,
        LocalDateTime createdAt,
        LocalDateTime startedAt
) {
}
