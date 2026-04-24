package com.ssafy.be.domain.game.service;

import com.ssafy.be.domain.game.entity.type.GameType;
import com.ssafy.be.domain.room.model.Room;

public interface GameHandler {
    GameType getType();

    void init(Room room);

    void start(Room room);

    void end(Room room);
}
