package com.ssafy.be.domain.game.dto.response;

import com.ssafy.be.domain.game.entity.Game;
import com.ssafy.be.domain.game.entity.type.GameType;
import io.swagger.v3.oas.annotations.media.Schema;
import lombok.Builder;

import java.time.LocalDateTime;

@Builder
@Schema(description = "게임 상세 조회 response")
public record GameDetailResponse(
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

        @Schema(description = "게임별 설정 값(JSON 문자열)", example = "{\"round\":3,\"hint\":true}")
        String config,

        @Schema(description = "제작자", example = "김채윤")
        String author,

        @Schema(description = "생성 일시", example = "2026-04-16T14:30:00")
        LocalDateTime createdAt
) {
    public static GameDetailResponse of(Game game) {
        return GameDetailResponse.builder()
                .gameId(game.getId())
                .type(game.getType())
                .title(game.getTitle())
                .description(game.getDescription())
                .estimatedSeconds(game.getEstimatedSeconds())
                .config(game.getConfig())
                .author(game.getAuthor())
                .createdAt(game.getCreatedAt())
                .build();
    }
}
