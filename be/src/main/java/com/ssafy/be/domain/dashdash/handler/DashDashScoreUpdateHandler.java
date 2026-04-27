package com.ssafy.be.domain.dashdash.handler;

import com.ssafy.be.domain.auth.exception.AuthErrorType;
import com.ssafy.be.domain.dashdash.dto.request.DashScoreUpdatePayload;
import com.ssafy.be.domain.dashdash.exception.DashDashErrorType;
import com.ssafy.be.domain.dashdash.service.DashDashHandler;
import com.ssafy.be.domain.game.entity.type.GameType;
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
public class DashDashScoreUpdateHandler implements GameEventHandler {
    private final DashDashHandler dashDashHandler;
    private final JsonConverter jsonConverter;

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
        Long userId = parseUserId(principal);
        DashScoreUpdatePayload payload = convertPayload(request);
        try {
            dashDashHandler.handleScoreUpdate(roomId, userId, payload);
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

    private DashScoreUpdatePayload convertPayload(StompRequest<?> request) {
        if (request.payload() == null) {
            throw new WebSocketException(DashDashErrorType.INVALID_PAYLOAD);
        }
        try {
            return jsonConverter.convert(request.payload(), DashScoreUpdatePayload.class);
        } catch (IllegalArgumentException e) {
            throw new WebSocketException(DashDashErrorType.INVALID_PAYLOAD);
        }
    }
}
