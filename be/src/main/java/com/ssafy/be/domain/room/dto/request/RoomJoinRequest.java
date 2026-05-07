package com.ssafy.be.domain.room.dto.request;

import io.swagger.v3.oas.annotations.media.Schema;

@Schema(description = "방 입장 요청 (비공개 방은 코드 필요)")
public record RoomJoinRequest(
        @Schema(description = "입장 코드 (비공개 방·비호스트만 필수)", example = "A1B2C3")
        String pin
) {
}
