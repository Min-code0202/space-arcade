package com.ssafy.be.domain.inthehexagon.handler;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.ssafy.be.domain.game.entity.type.GameType;
import com.ssafy.be.domain.inthehexagon.dto.request.HexagonSocketRequest;
import com.ssafy.be.domain.inthehexagon.service.HexagonSocketService;
import com.ssafy.be.global.websocket.dto.request.StompRequest;
import com.ssafy.be.global.websocket.handler.GameEventHandler;
import com.ssafy.be.global.websocket.publisher.type.RoomEventType;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Component;

import java.security.Principal;

@RequiredArgsConstructor
@Component
public class HexagonEndMinigameHandler implements GameEventHandler {
    private final HexagonSocketService hexagonSocketService;
    private final ObjectMapper objectMapper;

    @Override
    public RoomEventType getEventType() {
        return RoomEventType.IN_THE_HEXAGON_END_MINIGAME;
    }

    @Override
    public GameType getGameType() {
        return GameType.IN_THE_HEXAGON;
    }

    @Override
    public void handle(StompRequest<?> request, String roomId, Principal principal) {
        hexagonSocketService.handle(
                new HexagonSocketRequest("IN_THE_HEXAGON_END_MINIGAME", toJsonNode(request.payload())),
                roomId,
                principal
        );
    }

    private JsonNode toJsonNode(Object payload) {
        return payload == null ? null : objectMapper.valueToTree(payload);
    }
}
