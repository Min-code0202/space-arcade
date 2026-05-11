package com.ssafy.be.domain.drilldown.handler;

import com.ssafy.be.domain.drilldown.service.DrillDownHandler;
import com.ssafy.be.domain.game.entity.type.GameType;
import com.ssafy.be.global.websocket.dto.request.StompRequest;
import com.ssafy.be.global.websocket.handler.GameEventHandler;
import com.ssafy.be.global.websocket.publisher.type.RoomEventType;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Component;

import java.security.Principal;

/**
 * 클라가 DRILL_DOWN_READY를 보내면 DrillDownHandler.handleReady()로 위임.
 *
 * [목적]
 *   start()의 BROADCAST DRILL_DOWN_START가 fe App 마운트 전에 발화되어 누락되는 경우 회피.
 *   각 클라가 마운트 후 READY 송신 → BE가 PRIVATE으로 START 재발행해 보장.
 *   (BulletDodge / DashDash와 동일 패턴)
 */
@Component
@RequiredArgsConstructor
public class DrillDownReadyEventHandler implements GameEventHandler {

    private final DrillDownHandler drillDownHandler;

    @Override
    public GameType getGameType() {
        return GameType.DRILL_DOWN;
    }

    @Override
    public RoomEventType getEventType() {
        return RoomEventType.DRILL_DOWN_READY;
    }

    @Override
    public void handle(StompRequest<?> request, String roomId, Principal principal) {
        drillDownHandler.handleReady(roomId, Long.parseLong(principal.getName()));
    }
}
