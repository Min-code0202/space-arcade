package com.ssafy.be.global.websocket.handler;

import com.ssafy.be.domain.game.entity.type.GameType;

// 미니게임 전용 이벤트
public interface GameEventHandler extends RoomEventHandler{

    GameType getGameType();
}
