package com.ssafy.be.domain.game.service;

import com.ssafy.be.domain.game.entity.type.GameType;

public interface GameFlow {

    GameType getGameType();

    void onGameStarted(String roomId);

    void onGameEnded(String roomId);
}