package com.ssafy.be.domain.game.service;

import com.ssafy.be.domain.game.entity.type.GameType;
import com.ssafy.be.domain.room.model.Room;

/**
 * 미니게임 라이프사이클 핸들러.
 *
 * 각 미니게임은 이 인터페이스를 구현하여 init → start → end 순서로 호출된다.
 * scheduledStartAt(게임 playable phase 시작 시각, epoch ms)은 GameService.loadNextGame에서
 * 1회 계산되어 GAME_LOAD payload와 start() 양쪽에 동일한 값으로 전달된다.
 * 각 handler는 자체적으로 offset 상수를 두지 말고 받은 scheduledStartAt을 그대로 사용해야 한다.
 */
public interface GameHandler {
    GameType getType();

    void init(Room room);

    /**
     * @param scheduledStartAt 게임 playable phase가 시작되는 절대 시각(epoch ms).
     *                         *_START 페이로드의 scheduledStartAt 및 게임 내부 시점 계산에 사용.
     */
    void start(Room room, long scheduledStartAt);

    void end(Room room);
}
