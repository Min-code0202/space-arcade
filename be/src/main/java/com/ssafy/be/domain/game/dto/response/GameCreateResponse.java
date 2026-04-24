package com.ssafy.be.domain.game.dto.response;

import io.swagger.v3.oas.annotations.media.Schema;
import lombok.Builder;

@Builder
@Schema(description = "게임 생성 response")
public record GameCreateResponse(
        @Schema(description = "게임 ID", example = "1")
        Long gameId
) {
    public static GameCreateResponse of(Long gameId) {
        return GameCreateResponse.builder()
                .gameId(gameId)
                .build();
    }
}

