package com.ssafy.be.domain.elementclash.handler;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.ssafy.be.domain.elementclash.dto.request.ElementClashSocketRequest;
import com.ssafy.be.domain.elementclash.service.ElementClashSocketService;
import com.ssafy.be.domain.game.entity.type.GameType;
import com.ssafy.be.global.websocket.dto.request.StompRequest;
import com.ssafy.be.global.websocket.handler.GameEventHandler;
import com.ssafy.be.global.websocket.publisher.type.RoomEventType;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Component;

import java.security.Principal;

@RequiredArgsConstructor
@Component
public class ElementScoreUpdateHandler implements GameEventHandler {
    private final ElementClashSocketService elementClashSocketService;
    private final ObjectMapper objectMapper;

    @Override
    public RoomEventType getEventType() {
        return RoomEventType.ELEMENT_SCORE_UPDATE;
    }

    @Override
    public GameType getGameType() {
        return GameType.ELEMENT_CLASH;
    }

    @Override
    public void handle(StompRequest<?> request, String roomId, Principal principal) {
        elementClashSocketService.handle(
                new ElementClashSocketRequest("ELEMENT_SCORE_UPDATE", toJsonNode(request.payload())),
                roomId,
                principal
        );
    }

    private JsonNode toJsonNode(Object payload) {
        return payload == null ? null : objectMapper.valueToTree(payload);
    }
}
