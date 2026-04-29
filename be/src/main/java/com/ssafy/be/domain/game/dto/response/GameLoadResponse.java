package com.ssafy.be.domain.game.dto.response;

import com.ssafy.be.domain.game.entity.Game;
import com.ssafy.be.domain.game.entity.type.GameType;
import lombok.Builder;

import java.time.LocalDateTime;
import java.util.List;

@Builder
public record GameLoadResponse(
        long currentGameOrder,
        int totalGameCount,
        Long gameId,
        GameType gameType,
        String title,
        String description,
        Integer estimatedSeconds,
        TimerDto timer,
        String config,
        String author,
        List<GameType> gameHistories
) {
    public static GameLoadResponse of(Game game, long currentGameIndex, int totalGameCount, List<GameType> gameHistories) {
        LocalDateTime serverNow = LocalDateTime.now();

        return GameLoadResponse.builder()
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
                .gameHistories(gameHistories)
                .build();
    }
}
