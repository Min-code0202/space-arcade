package com.ssafy.be.domain.dashdash.handler;

import com.ssafy.be.domain.auth.exception.AuthErrorType;
import com.ssafy.be.domain.dashdash.service.DashDashHandler;
import com.ssafy.be.domain.game.entity.type.GameType;
import com.ssafy.be.global.exception.BusinessException;
import com.ssafy.be.global.websocket.dto.request.StompRequest;
import com.ssafy.be.global.websocket.exception.WebSocketException;
import com.ssafy.be.global.websocket.handler.GameEventHandler;
import com.ssafy.be.global.websocket.publisher.type.RoomEventType;
import lombok.RequiredArgsConstructor;
import org.springframework.messaging.simp.SimpAttributesContextHolder;
import org.springframework.stereotype.Component;

import java.security.Principal;

@RequiredArgsConstructor
@Component
public class DashDashReadyHandler implements GameEventHandler {
    private final DashDashHandler dashDashHandler;

    @Override
    public RoomEventType getEventType() {
        return RoomEventType.DASH_DASH_READY;
    }

    @Override
    public GameType getGameType() {
        return GameType.DASH_DASH;
    }

    @Override
    public void handle(StompRequest<?> request, String roomId, Principal principal) {
        Long userId = parseUserId(principal);
        try {
            dashDashHandler.handleReady(roomId, userId, resolveSessionId());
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

    private String resolveSessionId() {
        try {
            return SimpAttributesContextHolder.currentAttributes().getSessionId();
        } catch (IllegalStateException e) {
            return null;
        }
    }
}
