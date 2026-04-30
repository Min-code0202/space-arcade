package com.ssafy.be.domain.wordmemory.listener;

import com.ssafy.be.domain.wordmemory.service.WordMemoryHandler;
import lombok.RequiredArgsConstructor;
import org.springframework.context.event.EventListener;
import org.springframework.stereotype.Component;
import org.springframework.web.socket.messaging.SessionDisconnectEvent;

/**
 * 마지막 게임이 WORD_MEMORY일 때 사용자 disconnect 시 timeout(102s) 대기 없이 즉시 GAME_END 발화.
 */
@RequiredArgsConstructor
@Component
public class WordMemoryDisconnectListener {
    private final WordMemoryHandler wordMemoryHandler;

    @EventListener
    public void handleDisconnect(SessionDisconnectEvent event) {
        wordMemoryHandler.handleDisconnect(event.getSessionId());
    }
}
