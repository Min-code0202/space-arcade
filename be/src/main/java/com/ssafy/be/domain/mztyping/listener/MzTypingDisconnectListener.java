package com.ssafy.be.domain.mztyping.listener;

import com.ssafy.be.domain.mztyping.service.MzTypingHandler;
import lombok.RequiredArgsConstructor;
import org.springframework.context.event.EventListener;
import org.springframework.stereotype.Component;
import org.springframework.web.socket.messaging.SessionDisconnectEvent;

/**
 * MZ_TYPING disconnect 처리. 라운드별 timeout 기반이라 즉시 종료는 없지만,
 * 현재 라운드 submitted에 마킹하여 ranking 계산이 disconnect한 사용자에 막히지 않도록 함.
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
