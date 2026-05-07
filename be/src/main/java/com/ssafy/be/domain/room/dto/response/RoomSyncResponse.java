package com.ssafy.be.domain.room.dto.response;

import com.ssafy.be.domain.room.model.Room;
import com.ssafy.be.domain.room.model.type.RoomStatus;
import com.ssafy.be.domain.room.model.type.RoomVisibility;
import io.swagger.v3.oas.annotations.media.Schema;
import lombok.Builder;

import java.time.LocalDateTime;
import java.util.List;

@Builder
public record RoomSyncResponse(
        String title,
        String hostNickname,
        int gameCount,
        RoomStatus status,
        RoomVisibility visibility,
        int participantCount,
        @Schema(description = "초대 코드 (대기실 공유용). 방 참가자 동기화 시 모두 포함", nullable = true)
        String invitePin,
        LocalDateTime createdAt,
        List<String> participantNicknames
) {
    public static RoomSyncResponse of(
            Room room,
            String hostNickname,
            List<String> participantNicknames
    ) {
        RoomVisibility vis = room.visibility() != null ? room.visibility() : RoomVisibility.PUBLIC;
        return RoomSyncResponse.builder()
                .title(room.title())
                .hostNickname(hostNickname)
                .gameCount(room.gameCount())
                .status(room.status())
                .visibility(vis)
                .participantCount(room.participantCount())
                .invitePin(room.invitePin())
                .createdAt(room.createdAt())
                .participantNicknames(participantNicknames)
                .build();
    }
}
