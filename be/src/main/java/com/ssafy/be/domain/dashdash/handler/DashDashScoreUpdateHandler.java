package com.ssafy.be.domain.dashdash.handler;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.ssafy.be.domain.dashdash.dto.request.DashSocketRequest;
import com.ssafy.be.domain.dashdash.service.DashSocketService;
import com.ssafy.be.domain.game.entity.type.GameType;
import com.ssafy.be.global.websocket.dto.request.StompRequest;
import com.ssafy.be.global.websocket.handler.GameEventHandler;
import com.ssafy.be.global.websocket.publisher.type.RoomEventType;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Component;

import java.security.Principal;

@RequiredArgsConstructor
@Component
public class DashDashScoreUpdateHandler implements GameEventHandler {
    private final DashSocketService dashSocketService;
    private final ObjectMapper objectMapper;

    @Override
    public RoomEventType getEventType() {
        return RoomEventType.DASH_DASH_SCORE_UPDATE;
    }

    @Override
    public GameType getGameType() {
        return GameType.DASH_DASH;
    }

    @Override
    public void handle(StompRequest<?> request, String roomId, Principal principal) {
        dashSocketService.handle(
                new DashSocketRequest("DASH_DASH_SCORE_UPDATE", toJsonNode(request.payload())),
                roomId,
                principal
        );
    }

    private JsonNode toJsonNode(Object payload) {
        return payload == null ? null : objectMapper.valueToTree(payload);
    }
}
