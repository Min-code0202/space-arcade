package com.ssafy.be.domain.mztyping.listener;

import com.ssafy.be.domain.mztyping.service.MzTypingHandler;
import lombok.RequiredArgsConstructor;
import org.springframework.context.event.EventListener;
import org.springframework.stereotype.Component;
import org.springframework.web.socket.messaging.SessionDisconnectEvent;

/**
 * MZ_TYPING disconnect 시 세션–유저 바인딩 정리. submitted Redis 마킹은 하지 않는다(제출 막힘·0점 방지).
 */
@RequiredArgsConstructor
@Component
public class MzTypingDisconnectListener {
    private final MzTypingHandler mzTypingHandler;

    @EventListener
    public void handleDisconnect(SessionDisconnectEvent event) {
        mzTypingHandler.handleDisconnect(event.getSessionId());
    }
}
