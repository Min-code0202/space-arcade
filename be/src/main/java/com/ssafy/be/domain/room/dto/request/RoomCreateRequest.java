package com.ssafy.be.domain.room.dto.request;

import com.ssafy.be.domain.room.model.Room;
import com.ssafy.be.domain.room.model.type.RoomStatus;
import com.ssafy.be.domain.room.model.type.RoomVisibility;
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
        Integer gameCount,

        @Schema(description = "방 공개 여부 (미전달 시 PUBLIC)", example = "PUBLIC")
        RoomVisibility visibility
) {
    public Room toEntity(String roomId, Long hostId, String invitePin, RoomVisibility resolvedVisibility) {
        return Room.builder()
                .roomId(roomId)
                .hostId(hostId)
                .title(title)
                .gameCount(gameCount)
                .currentGameIndex(-1)
                .status(RoomStatus.WAITING)
                .visibility(resolvedVisibility)
                .invitePin(invitePin)
                // 호스트는 create 시 participant Redis에 넣지 않음. 대기실 진입 시 joinRoom에서 +1 하므로
                // 여기서 1로 두면 호스트 첫 join 시 2로 중복 표시됨 → 0부터 시작.
                .participantCount(0)
                .createdAt(LocalDateTime.now())
                .build();
    }
}
