package com.ssafy.be.domain.inthehexagon.handler;

import com.ssafy.be.domain.auth.exception.AuthErrorType;
import com.ssafy.be.domain.game.entity.type.GameType;
import com.ssafy.be.domain.inthehexagon.dto.request.HexagonScoreUpdatePayload;
import com.ssafy.be.domain.inthehexagon.exception.HexagonErrorType;
import com.ssafy.be.domain.inthehexagon.service.InTheHexagonHandler;
import com.ssafy.be.global.exception.BusinessException;
import com.ssafy.be.global.util.JsonConverter;
import com.ssafy.be.global.websocket.dto.request.StompRequest;
import com.ssafy.be.global.websocket.exception.WebSocketException;
import com.ssafy.be.global.websocket.handler.GameEventHandler;
import com.ssafy.be.global.websocket.publisher.type.RoomEventType;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Component;

import java.security.Principal;

@RequiredArgsConstructor
@Component
public class HexagonScoreUpdateHandler implements GameEventHandler {
    private final InTheHexagonHandler inTheHexagonHandler;
    private final JsonConverter jsonConverter;

    @Override
    public RoomEventType getEventType() {
        return RoomEventType.IN_THE_HEXAGON_SCORE_UPDATE;
    }

    @Override
    public GameType getGameType() {
        return GameType.IN_THE_HEXAGON;
    }

    @Override
    public void handle(StompRequest<?> request, String roomId, Principal principal) {
        Long userId = parseUserId(principal);
        HexagonScoreUpdatePayload payload = convertPayload(request);
        try {
            inTheHexagonHandler.handleScoreUpdate(roomId, userId, payload);
        } catch (BusinessException e) {
            throw new WebSocketException(e.getErrorType());
        }
    }

    private Long parseUserId(Principal principal) {
        if (principal == null || principal.getName() == null || principal.getName().isBlank()) {
            throw new WebSocketException(AuthErrorType.FAILED_AUTHENTICATION);
        }
        try {
            return Long.parseLong(principal.getName());
        } catch (NumberFormatException e) {
            throw new WebSocketException(AuthErrorType.FAILED_AUTHENTICATION);
        }
    }

    private HexagonScoreUpdatePayload convertPayload(StompRequest<?> request) {
        if (request.payload() == null) {
            throw new WebSocketException(HexagonErrorType.INVALID_PAYLOAD);
        }
        try {
            return jsonConverter.convert(request.payload(), HexagonScoreUpdatePayload.class);
        } catch (IllegalArgumentException e) {
            throw new WebSocketException(HexagonErrorType.INVALID_PAYLOAD);
        }
    }
}
