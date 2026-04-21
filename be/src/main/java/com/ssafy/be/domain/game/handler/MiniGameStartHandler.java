package com.ssafy.be.domain.game.handler;

import com.ssafy.be.domain.game.service.GamePlayService;
import com.ssafy.be.global.websocket.dto.RoomPublishTask;
import com.ssafy.be.global.websocket.dto.request.StompRequest;
import com.ssafy.be.global.websocket.handler.RoomEventHandler;
import com.ssafy.be.global.websocket.publisher.RoomPublisher;
import com.ssafy.be.global.websocket.publisher.type.RoomEventType;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Component;

import java.security.Principal;

import static com.ssafy.be.global.websocket.publisher.type.RoomEventType.MINI_GAME_START;

@RequiredArgsConstructor
@Component
public class MiniGameStartHandler implements RoomEventHandler {
    private final GamePlayService gamePlayService;
    private final RoomPublisher roomPublisher;

    @Override
    public RoomEventType getEventType() {
        return MINI_GAME_START;
    }

    @Override
    public void handle(StompRequest<?> request, String roomId, Principal principal) {
        RoomPublishTask publishTask = gamePlayService.startMiniGame(roomId, Long.parseLong(principal.getName()));

        roomPublisher.publish(publishTask);
    }
}
