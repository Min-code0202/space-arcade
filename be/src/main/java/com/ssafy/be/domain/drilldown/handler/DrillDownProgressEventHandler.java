package com.ssafy.be.domain.drilldown.handler;

import com.ssafy.be.domain.drilldown.dto.request.DrillDownProgressRequest;
import com.ssafy.be.domain.drilldown.service.DrillDownHandler;
import com.ssafy.be.domain.game.entity.type.GameType;
import com.ssafy.be.global.util.JsonConverter;
import com.ssafy.be.global.websocket.dto.request.StompRequest;
import com.ssafy.be.global.websocket.handler.GameEventHandler;
import com.ssafy.be.global.websocket.publisher.type.RoomEventType;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Component;

import java.security.Principal;

/**
 * 클라가 진행 깊이 보고 (`DRILL_DOWN_PROGRESS`)를 보내면 DrillDownHandler에 위임.
 * 1초 throttle로 들어오며 세션에 currentDepth만 갱신 — broadcast는 하지 않음(기본 흐름).
 */
@Component
@RequiredArgsConstructor
public class DrillDownProgressEventHandler implements GameEventHandler {

    private final DrillDownHandler drillDownHandler;
    private final JsonConverter jsonConverter;

    @Override
    public GameType getGameType() {
        return GameType.DRILL_DOWN;
    }

    @Override
    public RoomEventType getEventType() {
        return RoomEventType.DRILL_DOWN_PROGRESS;
    }

    @Override
    public void handle(StompRequest<?> request, String roomId, Principal principal) {
        DrillDownProgressRequest payload = jsonConverter.convert(request.payload(), DrillDownProgressRequest.class);
        drillDownHandler.onProgress(roomId, Long.parseLong(principal.getName()), payload.currentDepth());
    }
}
