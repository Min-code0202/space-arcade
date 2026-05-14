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
        List<GameType> gameHistories,
        /**
         * 미니게임의 playable phase가 시작되는 절대 시각(epoch ms).
         * GAME_LOAD 시점 + GAME_START_DELAY_SECONDS(3s) + MATCH_START_DELAY_SECONDS(10s) = +13s.
         * FE는 이 값을 deadline으로 사용하여 슬롯/포탈을 컷오프하고, 모든 클라이언트가
         * 동일 wall-clock에 카운트다운을 시작하도록 동기화한다 (단일 소스 원칙).
         */
        long scheduledStartAt
) {
    public static GameLoadResponse of(
            Game game,
            long currentGameIndex,
            int totalGameCount,
            List<GameType> gameHistories,
            long scheduledStartAt
    ) {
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
                .scheduledStartAt(scheduledStartAt)
                .build();
    }
}
