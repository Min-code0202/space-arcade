package com.ssafy.be.domain.game.service;

import com.ssafy.be.domain.game.entity.Game;
import com.ssafy.be.domain.room.model.Room;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Component;

@RequiredArgsConstructor
@Component
public class GameExecutor {

    private final GameHandlerRegistry handlerRegistry;

    /**
     * 미니게임 라이프사이클 진입점.
     *
     * @param scheduledStartAt 게임 playable phase가 시작되는 절대 시각(epoch ms).
     *                         GameService.loadNextGame에서 1회 계산되어 GAME_LOAD payload와
     *                         이 메서드 양쪽에 동일한 값으로 전달된다 (단일 소스 원칙).
     *                         각 handler는 자체 offset 상수를 두지 않고 이 값을 그대로 사용해
     *                         *_START 페이로드의 scheduledStartAt 및 게임 내부 시점 계산에 활용한다.
     */
    public void execute(Room room, Game game, long scheduledStartAt) {
        GameHandler handler = handlerRegistry.get(game.getType());

        handler.init(room);

        handler.start(room, scheduledStartAt);
    }
}
