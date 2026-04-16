package com.ssafy.be.domain.room.dto.response;

import io.swagger.v3.oas.annotations.media.Schema;
import lombok.Builder;

@Builder
@Schema(description = "방 생성 response")
public record RoomCreateResponse(
        @Schema(description = "방 ID", example = "550e8400-e29b-41d4-a716-446655440000")
        String roomId
) {
    public static RoomCreateResponse of(String roomId) {
        return RoomCreateResponse.builder()
                .roomId(roomId)
                .build();
    }
}
