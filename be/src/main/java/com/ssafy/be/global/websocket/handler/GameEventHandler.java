package com.ssafy.be.global.websocket.handler;

import com.ssafy.be.domain.game.entity.type.GameType;

// 게임 모듈 이벤트
public interface GameEventHandler extends RoomEventHandler{

    GameType getGameType();
}
