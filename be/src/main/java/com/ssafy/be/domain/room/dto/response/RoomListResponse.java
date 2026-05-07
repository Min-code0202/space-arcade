package com.ssafy.be.domain.room.dto.response;

import com.ssafy.be.domain.room.model.Room;
import com.ssafy.be.domain.room.model.type.RoomStatus;
import com.ssafy.be.domain.room.model.type.RoomVisibility;
import io.swagger.v3.oas.annotations.media.Schema;
import lombok.Builder;

@Schema(description = "방 목록 조회 응답")
@Builder
public record RoomListResponse(
        @Schema(description = "방 ID", example = "550e8400-e29b-41d4-a716-446655440000")
        String roomId,

        @Schema(description = "방 제목", example = "초보 환영 방")
        String title,

        @Schema(description = "게임 문제 수", example = "10")
        int gameCount,

        @Schema(description = "예상 소요 시간(초)", example = "300")
        int estimatedSeconds,

        @Schema(description = "방 상태", example = "WAITING")
        RoomStatus status,

        @Schema(description = "공개 여부", example = "PUBLIC")
        RoomVisibility visibility,

        @Schema(description = "현재 참여 인원", example = "3")
        int participantCount
) {
    public static RoomListResponse of(Room room, int estimatedSeconds) {
        RoomVisibility vis = room.visibility() != null ? room.visibility() : RoomVisibility.PUBLIC;
        return RoomListResponse.builder()
                .roomId(room.roomId())
                .title(room.title())
                .gameCount(room.gameCount())
                .estimatedSeconds(estimatedSeconds)
                .status(room.status())
                .visibility(vis)
                .participantCount(room.participantCount())
                .build();
    }
}
