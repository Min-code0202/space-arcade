package com.ssafy.be.domain.room.model;

import com.ssafy.be.domain.room.model.type.RoomStatus;
import com.ssafy.be.domain.room.model.type.RoomVisibility;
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
        RoomVisibility visibility,
        int participantCount,
        /** 6자리 영숫자 초대 코드 (Redis 저장, ROOM_SYNC로 참가자에게 전달) */
        String invitePin,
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

    /** Redis 구버전 데이터 등 visibility 가 없으면 공개로 간주 */
    public boolean isPrivateRoom() {
        return RoomVisibility.PRIVATE == visibility;
    }

    public boolean hasNextGame() {
        return !isGameIndexEnded(currentGameIndex + 1);
    }

    public boolean isGameIndexEnded(int gameIndex) {
        return gameIndex >= gameCount;
    }
}
