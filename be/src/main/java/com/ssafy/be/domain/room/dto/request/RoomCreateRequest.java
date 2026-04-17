package com.ssafy.be.domain.room.dto.request;

import com.ssafy.be.domain.room.model.Room;
import com.ssafy.be.domain.room.model.type.RoomStatus;
import io.swagger.v3.oas.annotations.media.Schema;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import lombok.Builder;

import java.time.LocalDateTime;

@Builder
@Schema(description = "방 생성 request")
public record RoomCreateRequest(
        @Schema(description = "제목", example = "드루와")
        @NotBlank
        String title,

        @Schema(description = "게임 개수", example = "3")
        @NotNull
        Integer gameCount
) {
    public Room toEntity(String roomId, Long hostId) {
        return Room.builder()
                .roomId(roomId)
                .hostId(hostId)
                .title(title)
                .gameCount(gameCount)
                .currentGameIndex(-1)
                .status(RoomStatus.WAITING)
                .participantCount(0)
                .createdAt(LocalDateTime.now())
                .build();
    }
}
