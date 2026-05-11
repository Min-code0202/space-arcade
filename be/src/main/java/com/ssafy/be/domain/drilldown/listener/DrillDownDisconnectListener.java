package com.ssafy.be.domain.drilldown.listener;

import com.ssafy.be.domain.drilldown.service.DrillDownHandler;
import lombok.RequiredArgsConstructor;
import org.springframework.context.event.EventListener;
import org.springframework.stereotype.Component;
import org.springframework.web.socket.messaging.SessionDisconnectEvent;

/**
 * 마지막 게임이 DRILL_DOWN일 때 사용자 disconnect 시 GAME_END 누락 방어.
 * disconnect한 사용자를 markFinished(0m)로 처리하여 isAllFinished 조건 트리거.
 */
@RequiredArgsConstructor
@Component
public class DrillDownDisconnectListener {
    private final DrillDownHandler drillDownHandler;

    @EventListener
    public void handleDisconnect(SessionDisconnectEvent event) {
        drillDownHandler.handleDisconnect(event.getSessionId());
    }
}
