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

    /**
     * 사용자 재접속(새로고침/재연결) 시 호출.
     * 활성 세션이 있으면 그 사용자에게 PRIVATE으로 START 페이로드를 재발행하고 true 반환,
     * 세션이 없거나(아직 start 전 / 이미 end 후) 재발행 못 하면 false.
     *
     * 반환값을 보고 Shell(GameService.resyncCurrentGame)이 GAME_LOAD를 PRIVATE으로 보낼지
     * 결정한다. between-games(직전 게임 종료 후 다음 게임 schedule 대기 중) 시점에 false를
     * 반환해야 FE가 끝난 게임 모듈을 잘못 마운트하는 버그를 막을 수 있다.
     *
     * 기본 구현은 no-op + false — 게임별로 자체 세션 매니저가 있으면 override.
     */
    default boolean handleResync(String roomId, Long userId) {
        return false;
    }
}
