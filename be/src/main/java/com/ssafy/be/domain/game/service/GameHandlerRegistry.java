package com.ssafy.be.domain.game.service;

import com.ssafy.be.domain.game.entity.type.GameType;
import com.ssafy.be.domain.game.exception.GameErrorType;
import com.ssafy.be.global.websocket.exception.WebSocketException;
import org.springframework.stereotype.Component;

import java.util.List;
import java.util.Map;
import java.util.stream.Collectors;

@Component
public class GameHandlerRegistry {
    private final Map<GameType, GameHandler> handlerMap;

    public GameHandlerRegistry(List<GameHandler> handlers) {
        this.handlerMap = handlers.stream()
                .collect(Collectors.toMap(GameHandler::getType, h -> h));
    }

    public GameHandler get(GameType type) {
        GameHandler handler = handlerMap.get(type);

        if (handler == null) {
            throw new WebSocketException(GameErrorType.NOT_SUPPORTED_GAME_TYPE);
        }

        return handler;
    }
}
