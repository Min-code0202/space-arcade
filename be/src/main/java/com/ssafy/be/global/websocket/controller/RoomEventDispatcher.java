package com.ssafy.be.global.websocket.controller;


import com.ssafy.be.domain.game.entity.type.GameType;
import com.ssafy.be.domain.game.exception.GameErrorType;
import com.ssafy.be.domain.game.service.GameService;
import com.ssafy.be.domain.room.exception.RoomErrorType;
import com.ssafy.be.domain.room.scheduler.RoomLeaveScheduler;
import com.ssafy.be.domain.room.service.RoomService;
import com.ssafy.be.domain.room.service.RoomSessionRegistry;
import com.ssafy.be.global.websocket.dto.request.StompRequest;
import com.ssafy.be.global.websocket.exception.WebSocketException;
import com.ssafy.be.global.websocket.handler.GameEventHandler;
import com.ssafy.be.global.websocket.handler.RoomEventHandler;
import com.ssafy.be.global.websocket.publisher.type.RoomEventType;
import org.springframework.messaging.simp.SimpAttributes;
import org.springframework.messaging.simp.SimpAttributesContextHolder;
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
    private final RoomSessionRegistry sessionRegistry;
    private final RoomLeaveScheduler leaveScheduler;

    public RoomEventDispatcher(
            List<RoomEventHandler> handlers,
            RoomService roomService,
            GameService gameService,
            RoomSessionRegistry sessionRegistry,
            RoomLeaveScheduler leaveScheduler
    ) {
        this.handlerMap = handlers.stream()
                .collect(Collectors.toMap(RoomEventHandler::getEventType, h -> h));

        this.roomService = roomService;
        this.gameService = gameService;
        this.sessionRegistry = sessionRegistry;
        this.leaveScheduler = leaveScheduler;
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

        // 사용자가 메시지를 보낸 시점 = 살아있는 세션. sessionId↔(roomId, userId) 바인딩하고
        // grace period가 진행 중이면 즉시 취소(새로고침으로 곧바로 재연결한 케이스).
        bindSessionAndCancelPendingLeave(roomId, principal);

        handler.handle(request, roomId, principal);
    }

    private void bindSessionAndCancelPendingLeave(String roomId, Principal principal) {
        String sessionId;
        try {
            SimpAttributes attributes = SimpAttributesContextHolder.currentAttributes();
            sessionId = attributes.getSessionId();
        } catch (IllegalStateException ignored) {
            return; // STOMP 컨텍스트 외부 호출(이론적으로 dispatch 경로는 항상 안에 있지만 방어)
        }
        if (sessionId == null || sessionId.isBlank()) return;

        Long userId;
        try {
            userId = Long.parseLong(principal.getName());
        } catch (NumberFormatException e) {
            return;
        }

        sessionRegistry.bind(sessionId, roomId, userId);
        leaveScheduler.cancel(userId);
    }
}