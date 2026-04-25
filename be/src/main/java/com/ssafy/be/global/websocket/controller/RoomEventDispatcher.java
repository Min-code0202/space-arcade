package com.ssafy.be.global.websocket.controller;


import com.ssafy.be.domain.game.entity.type.GameType;
import com.ssafy.be.domain.game.exception.GameErrorType;
import com.ssafy.be.domain.game.service.GameService;
import com.ssafy.be.domain.room.exception.RoomErrorType;
import com.ssafy.be.domain.room.service.RoomService;
import com.ssafy.be.global.websocket.dto.request.StompRequest;
import com.ssafy.be.global.websocket.exception.WebSocketException;
import com.ssafy.be.global.websocket.handler.GameEventHandler;
import com.ssafy.be.global.websocket.handler.RoomEventHandler;
import com.ssafy.be.global.websocket.publisher.type.RoomEventType;
import org.springframework.stereotype.Component;

import java.security.Principal;
import java.util.List;
import java.util.Map;
import java.util.stream.Collectors;


@Component
public class RoomEventDispatcher {
    private final Map<RoomEventType, RoomEventHandler> handlerMap;
    private final RoomService roomService;
    private final GameService gameService;

    public RoomEventDispatcher(List<RoomEventHandler> handlers, RoomService roomService, GameService gameService) {
        this.handlerMap = handlers.stream()
                .collect(Collectors.toMap(RoomEventHandler::getEventType, h -> h));

        this.roomService = roomService;
        this.gameService = gameService;
    }

    public void dispatch(StompRequest<?> request, String roomId, Principal principal) {
        RoomEventHandler handler = handlerMap.get(request.eventType());

        if (handler == null) {
            throw new WebSocketException(RoomErrorType.INVALID_ROOM_EVENT_TYPE);
        }

        // 게임 전용 핸들러면 현재 진행 중인 게임과 일치하는지 검증
        if (handler instanceof GameEventHandler gameHandler) {
            GameType currentGame = gameService.getCurrentGame(roomId);

            if (gameHandler.getGameType() != currentGame) {
                throw new WebSocketException(GameErrorType.INVALID_GAME_EVENT_TYPE);
            }
        }

        handler.handle(request, roomId, principal);
    }
}