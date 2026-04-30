package com.ssafy.be.domain.bubbleboom.listener;

import com.ssafy.be.domain.bubbleboom.service.BubbleBoomHandler;
import lombok.RequiredArgsConstructor;
import org.springframework.context.event.EventListener;
import org.springframework.stereotype.Component;
import org.springframework.web.socket.messaging.SessionDisconnectEvent;

/**
 * 마지막 게임이 BUBBLE_BOOM일 때 사용자 disconnect 시 GAME_END 누락 방어.
 * disconnect한 사용자를 "제출 완료"로 카운트하여 즉시 종료 판정 트리거.
 */
@RequiredArgsConstructor
@Component
public class BubbleBoomDisconnectListener {
    private final BubbleBoomHandler bubbleBoomHandler;

    @EventListener
    public void handleDisconnect(SessionDisconnectEvent event) {
        bubbleBoomHandler.handleDisconnect(event.getSessionId());
    }
}
