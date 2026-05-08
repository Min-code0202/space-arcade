package com.ssafy.be.domain.froghop.handler;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.ssafy.be.domain.froghop.dto.request.FrogHopSocketRequest;
import com.ssafy.be.domain.froghop.service.FrogHopSocketService;
import com.ssafy.be.domain.game.entity.type.GameType;
import com.ssafy.be.global.websocket.dto.request.StompRequest;
import com.ssafy.be.global.websocket.handler.GameEventHandler;
import com.ssafy.be.global.websocket.publisher.type.RoomEventType;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Component;

import java.security.Principal;

@RequiredArgsConstructor
@Component
public class FrogHopScoreUpdateHandler implements GameEventHandler {
    private final FrogHopSocketService frogHopSocketService;
    private final ObjectMapper objectMapper;

    @Override
    public RoomEventType getEventType() {
        return RoomEventType.FROG_HOP_SCORE_UPDATE;
    }

    @Override
    public GameType getGameType() {
        return GameType.FROG_HOP;
    }

    @Override
    public void handle(StompRequest<?> request, String roomId, Principal principal) {
        frogHopSocketService.handle(
                new FrogHopSocketRequest("FROG_HOP_SCORE_UPDATE", toJsonNode(request.payload())),
                roomId,
                principal
        );
    }

    private JsonNode toJsonNode(Object payload) {
        return payload == null ? null : objectMapper.valueToTree(payload);
    }
}
