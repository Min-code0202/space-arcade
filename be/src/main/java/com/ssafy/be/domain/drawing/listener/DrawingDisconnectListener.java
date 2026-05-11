package com.ssafy.be.domain.drawing.listener;

import com.ssafy.be.domain.drawing.service.DrawingHandler;
import lombok.RequiredArgsConstructor;
import org.springframework.context.event.EventListener;
import org.springframework.stereotype.Component;
import org.springframework.web.socket.messaging.SessionDisconnectEvent;

/**
 * Draw-AI disconnect 시 세션-유저 바인딩 정리.
 * submitted Redis 마킹은 하지 않음 — 잠깐 끊긴 사이 실제 SUBMIT이 막혀 0점이 되는 버그 방지.
 * 미제출자는 라운드 종료 시 자동 0점 처리됨.
 */
@RequiredArgsConstructor
@Component
public class DrawingDisconnectListener {
    private final DrawingHandler drawingHandler;

    @EventListener
    public void handleDisconnect(SessionDisconnectEvent event) {
        drawingHandler.handleDisconnect(event.getSessionId());
    }
}
