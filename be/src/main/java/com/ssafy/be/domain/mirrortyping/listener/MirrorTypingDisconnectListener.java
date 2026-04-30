package com.ssafy.be.domain.mirrortyping.listener;

import com.ssafy.be.domain.mirrortyping.service.MirrorTypingHandler;
import lombok.RequiredArgsConstructor;
import org.springframework.context.event.EventListener;
import org.springframework.stereotype.Component;
import org.springframework.web.socket.messaging.SessionDisconnectEvent;

/**
 * 마지막 게임이 MIRROR_TYPING일 때 사용자가 GAME_END를 못 받고 ~155초 갇히는 버그 방어.
 * disconnect한 사용자를 "제출 완료"로 카운트하여 즉시 종료 판정 트리거.
 * CARROT/PLUM 패턴과 동일.
 */
@RequiredArgsConstructor
@Component
public class MirrorTypingDisconnectListener {
    private final MirrorTypingHandler mirrorTypingHandler;

    @EventListener
    public void handleDisconnect(SessionDisconnectEvent event) {
        mirrorTypingHandler.handleDisconnect(event.getSessionId());
    }
}
