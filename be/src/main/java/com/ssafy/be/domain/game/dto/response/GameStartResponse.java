package com.ssafy.be.domain.game.dto.response;

import com.ssafy.be.domain.game.entity.Game;
import com.ssafy.be.domain.game.entity.type.GameType;
import lombok.Builder;

import java.time.LocalDateTime;

@Builder
public record GameStartResponse(
        long currentGameOrder,
        int totalGameCount,
        Long gameId,
        GameType gameType,
        String title,
        String description,
        Integer estimatedSeconds,
        TimerDto timer,
        String config,
        String author
) {
    public static GameStartResponse of(Game game, long currentGameIndex, int totalGameCount) {
        LocalDateTime serverNow = LocalDateTime.now();

        return GameStartResponse.builder()
                .currentGameOrder(currentGameIndex + 1) // count이므로 1-based
                .totalGameCount(totalGameCount)
                .gameId(game.getId())
                .gameType(game.getType())
                .title(game.getTitle())
                .description(game.getDescription())
                .estimatedSeconds(game.getEstimatedSeconds())
                .timer(
                        TimerDto.of(game.getEstimatedSeconds(), serverNow, serverNow)
                )
                .config(game.getConfig())
                .author(game.getAuthor())
                .build();
    }
}
