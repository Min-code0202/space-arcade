package com.ssafy.be.domain.carrotraid.handler;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.ssafy.be.domain.carrotraid.dto.request.CarrotRaidSocketRequest;
import com.ssafy.be.domain.carrotraid.service.CarrotRaidSocketService;
import com.ssafy.be.domain.game.entity.type.GameType;
import com.ssafy.be.global.websocket.dto.request.StompRequest;
import com.ssafy.be.global.websocket.handler.GameEventHandler;
import com.ssafy.be.global.websocket.publisher.type.RoomEventType;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Component;

import java.security.Principal;

@RequiredArgsConstructor
@Component
public class CarrotScoreUpdateHandler implements GameEventHandler {
    private final CarrotRaidSocketService carrotRaidSocketService;
    private final ObjectMapper objectMapper;

    @Override
    public RoomEventType getEventType() {
        return RoomEventType.CARROT_SCORE_UPDATE;
    }

    @Override
    public GameType getGameType() {
        return GameType.CARROT_RAID;
    }

    @Override
    public void handle(StompRequest<?> request, String roomId, Principal principal) {
        carrotRaidSocketService.handle(
                new CarrotRaidSocketRequest("CARROT_SCORE_UPDATE", toJsonNode(request.payload())),
                roomId,
                principal
        );
    }

    private JsonNode toJsonNode(Object payload) {
        return payload == null ? null : objectMapper.valueToTree(payload);
    }
}
