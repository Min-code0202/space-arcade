package com.ssafy.be.domain.drilldown.handler;

import com.ssafy.be.domain.drilldown.dto.request.DrillDownFinishRequest;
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
 * 클라가 라운드 종료 보고 (`DRILL_DOWN_FINISH`)를 보내면 DrillDownHandler에 위임.
 * payload는 finalDepth / mineralBonusDepth / score 3필드.
 */
@Component
@RequiredArgsConstructor
public class DrillDownFinishEventHandler implements GameEventHandler {

    private final DrillDownHandler drillDownHandler;
    private final JsonConverter jsonConverter;

    @Override
    public GameType getGameType() {
        return GameType.DRILL_DOWN;
    }

    @Override
    public RoomEventType getEventType() {
        return RoomEventType.DRILL_DOWN_FINISH;
    }

    @Override
    public void handle(StompRequest<?> request, String roomId, Principal principal) {
        DrillDownFinishRequest payload = jsonConverter.convert(request.payload(), DrillDownFinishRequest.class);
        drillDownHandler.onFinish(
                roomId,
                Long.parseLong(principal.getName()),
                payload.finalDepth(),
                payload.mineralBonusDepth(),
                payload.score()
        );
    }
}
