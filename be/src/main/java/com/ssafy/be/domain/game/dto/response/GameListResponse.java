package com.ssafy.be.domain.game.dto.response;

import com.ssafy.be.domain.game.entity.Game;
import com.ssafy.be.domain.game.entity.type.GameType;
import io.swagger.v3.oas.annotations.media.Schema;
import lombok.Builder;

import java.time.LocalDateTime;

@Schema(description = "게임 목록 조회 응답")
@Builder
public record GameListResponse(
        @Schema(description = "게임 ID", example = "1")
        Long gameId,

        @Schema(description = "게임 타입", example = "DRAWING_MATCH")
        GameType type,

        @Schema(description = "게임 제목", example = "그림 유사도 배틀")
        String title,

        @Schema(description = "게임 설명", example = "제시된 그림을 가장 비슷하게 그리는 사람이 이기는 게임")
        String description,

        @Schema(description = "예상 소요 시간(초)", example = "60")
        Integer estimatedSeconds,

        @Schema(description = "제작자", example = "김채윤")
        String author,

        @Schema(description = "생성 일시", example = "2026-04-16T14:30:00")
        LocalDateTime createdAt
) {
    public static GameListResponse from(Game game) {
        return GameListResponse.builder()
                .gameId(game.getId())
                .type(game.getType())
                .title(game.getTitle())
                .description(game.getDescription())
                .estimatedSeconds(game.getEstimatedSeconds())
                .author(game.getAuthor())
                .createdAt(game.getCreatedAt())
                .build();
    }
}
