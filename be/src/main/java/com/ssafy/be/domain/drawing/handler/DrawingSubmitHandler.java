package com.ssafy.be.domain.drawing.handler;

import com.ssafy.be.domain.drawing.dto.request.DrawingSubmitRequest;
import com.ssafy.be.domain.drawing.service.DrawingHandler;
import com.ssafy.be.domain.game.entity.type.GameType;
import com.ssafy.be.global.util.JsonConverter;
import com.ssafy.be.global.websocket.dto.request.StompRequest;
import com.ssafy.be.global.websocket.handler.GameEventHandler;
import com.ssafy.be.global.websocket.publisher.type.RoomEventType;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Component;

import java.security.Principal;

/**
 * 클라 → 서버 DRAWING_SUBMIT 메시지 처리 — 점수를 DrawingHandler에 위임.
 */
@RequiredArgsConstructor
@Component
public class DrawingSubmitHandler implements GameEventHandler {
    private final DrawingHandler drawingHandler;
    private final JsonConverter jsonConverter;

    @Override
    public GameType getGameType() {
        return GameType.DRAWING;
    }

    @Override
    public RoomEventType getEventType() {
        return RoomEventType.DRAWING_SUBMIT;
    }

    @Override
    public void handle(StompRequest<?> request, String roomId, Principal principal) {
        DrawingSubmitRequest payload = jsonConverter.convert(request.payload(), DrawingSubmitRequest.class);
        drawingHandler.submitDrawing(payload, roomId, Long.parseLong(principal.getName()));
    }
}
