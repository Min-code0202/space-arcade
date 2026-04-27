package com.ssafy.be.domain.room.dto.response;

import com.ssafy.be.domain.room.model.Room;
import com.ssafy.be.domain.room.model.type.RoomStatus;
import lombok.Builder;

import java.time.LocalDateTime;
import java.util.List;

@Builder
public record RoomSyncResponse(
        String title,
        String hostNickname,
        int gameCount,
        RoomStatus status,
        int participantCount,
        LocalDateTime createdAt,
        List<String> participantNicknames
) {
    public static RoomSyncResponse of(Room room, String hostNickname, List<String> participantNicknames) {
        return RoomSyncResponse.builder()
                .title(room.title())
                .hostNickname(hostNickname)
                .gameCount(room.gameCount())
                .status(room.status())
                .participantCount(room.participantCount())
                .createdAt(room.createdAt())
                .participantNicknames(participantNicknames)
                .build();
    }
}
