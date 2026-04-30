package com.ssafy.be.domain.bulletdodge.listener;

import com.ssafy.be.domain.bulletdodge.service.BulletDodgeHandler;
import lombok.RequiredArgsConstructor;
import org.springframework.context.event.EventListener;
import org.springframework.stereotype.Component;
import org.springframework.web.socket.messaging.SessionDisconnectEvent;

/**
 * 마지막 게임이 BULLET_DODGE일 때 사용자 disconnect 시 GAME_END 누락 방어.
 * disconnect한 사용자를 markDead(0초)로 처리하여 isAllFinished 조건 트리거.
 */
@RequiredArgsConstructor
@Component
public class BulletDodgeDisconnectListener {
    private final BulletDodgeHandler bulletDodgeHandler;

    @EventListener
    public void handleDisconnect(SessionDisconnectEvent event) {
        bulletDodgeHandler.handleDisconnect(event.getSessionId());
    }
}
