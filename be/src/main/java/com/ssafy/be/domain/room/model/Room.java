package com.ssafy.be.domain.room.model;

import com.ssafy.be.domain.room.model.type.RoomStatus;
import lombok.Builder;

import java.time.LocalDateTime;
import java.util.Objects;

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
    public boolean isWaiting() {
        return RoomStatus.WAITING == status;
    }

    public boolean isMaxParticipantCount() {
        return participantCount >= 100; // 100명 제한
    }

    public boolean isHost(Long userId) {
        return Objects.equals(hostId, userId);
    }

    public boolean isGuest(Long userId) {
        return !isHost(userId);
    }

    public boolean hasNextGame() {
        return !isGameIndexEnded(currentGameIndex + 1);
    }

    public boolean isGameIndexEnded(int gameIndex) {
        return gameIndex >= gameCount;
    }
}
