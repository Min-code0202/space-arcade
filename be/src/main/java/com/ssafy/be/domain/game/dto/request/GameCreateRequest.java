package com.ssafy.be.domain.game.dto.request;

import com.fasterxml.jackson.databind.JsonNode;
import com.ssafy.be.domain.game.entity.Game;
import com.ssafy.be.domain.game.entity.type.GameType;
import io.swagger.v3.oas.annotations.media.Schema;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Positive;
import lombok.Builder;

@Builder
@Schema(description = "게임 생성 request")
public record GameCreateRequest(
        @Schema(description = "게임 타입", example = "DRAWING_MATCH")
        @NotNull
        GameType type,

        @Schema(description = "게임 제목", example = "찰칵 드로잉")
        @NotBlank
        String title,

        @Schema(description = "게임 설명", example = "제시된 그림을 가장 비슷하게 그리는 사람이 이기는 게임")
        @NotBlank
        String description,

        @Schema(description = "예상 소요 시간(초)", example = "60")
        @NotNull
        @Positive
        Integer estimatedSeconds,

        @Schema(description = "게임별 설정 값(JSON 객체)", example = "{\"round\":3,\"hint\":true}")
        @NotNull
        JsonNode config,

        @Schema(description = "제작자", example = "김채윤")
        @NotBlank
        String author
) {
    public Game toEntity() {
        return Game.builder()
                .type(type)
                .title(title)
                .description(description)
                .estimatedSeconds(estimatedSeconds)
                .config(config.toString())
                .author(author)
                .build();
    }
}
