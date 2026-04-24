package com.ssafy.be.domain.game.service;

import com.ssafy.be.domain.game.entity.Game;
import com.ssafy.be.domain.room.model.Room;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Component;

@RequiredArgsConstructor
@Component
public class GameExecutor {

    private final GameHandlerRegistry handlerRegistry;

    public void execute(Room room, Game game) {
        GameHandler handler = handlerRegistry.get(game.getType());

        handler.init(room);

        handler.start(room);
    }
}
