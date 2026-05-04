package com.ssafy.be.domain.plagueapothecary.handler;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.ssafy.be.domain.game.entity.type.GameType;
import com.ssafy.be.domain.plagueapothecary.dto.request.PlagueApothecarySocketRequest;
import com.ssafy.be.domain.plagueapothecary.service.PlagueApothecarySocketService;
import com.ssafy.be.global.websocket.dto.request.StompRequest;
import com.ssafy.be.global.websocket.handler.GameEventHandler;
import com.ssafy.be.global.websocket.publisher.type.RoomEventType;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Component;

import java.security.Principal;

@RequiredArgsConstructor
@Component
public class PlagueApothecaryScoreUpdateHandler implements GameEventHandler {
    private final PlagueApothecarySocketService plagueApothecarySocketService;
    private final ObjectMapper objectMapper;

    @Override
    public RoomEventType getEventType() {
        return RoomEventType.PLAGUE_APOTHECARY_SCORE_UPDATE;
    }

    @Override
    public GameType getGameType() {
        return GameType.PLAGUE_APOTHECARY;
    }

    @Override
    public void handle(StompRequest<?> request, String roomId, Principal principal) {
        plagueApothecarySocketService.handle(
                new PlagueApothecarySocketRequest("PLAGUE_APOTHECARY_SCORE_UPDATE", toJsonNode(request.payload())),
                roomId,
                principal
        );
    }

    private JsonNode toJsonNode(Object payload) {
        return payload == null ? null : objectMapper.valueToTree(payload);
    }
}
