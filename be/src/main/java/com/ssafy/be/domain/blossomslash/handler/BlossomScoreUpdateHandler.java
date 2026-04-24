package com.ssafy.be.domain.blossomslash.handler;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.ssafy.be.domain.blossomslash.dto.request.BlossomSlashSocketRequest;
import com.ssafy.be.domain.blossomslash.service.BlossomSlashSocketService;
import com.ssafy.be.domain.game.entity.type.GameType;
import com.ssafy.be.global.websocket.dto.request.StompRequest;
import com.ssafy.be.global.websocket.handler.GameEventHandler;
import com.ssafy.be.global.websocket.publisher.type.RoomEventType;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Component;

import java.security.Principal;

@RequiredArgsConstructor
@Component
public class BlossomScoreUpdateHandler implements GameEventHandler {
    private final BlossomSlashSocketService blossomSlashSocketService;
    private final ObjectMapper objectMapper;

    @Override
    public RoomEventType getEventType() {
        return RoomEventType.BLOSSOM_SCORE_UPDATE;
    }

    @Override
    public GameType getGameType() {
        return GameType.PLUM_BLOSSOM_SLASH;
    }

    @Override
    public void handle(StompRequest<?> request, String roomId, Principal principal) {
        blossomSlashSocketService.handle(
                new BlossomSlashSocketRequest("BLOSSOM_SCORE_UPDATE", toJsonNode(request.payload())),
                roomId,
                principal
        );
    }

    private JsonNode toJsonNode(Object payload) {
        return payload == null ? null : objectMapper.valueToTree(payload);
    }
}
