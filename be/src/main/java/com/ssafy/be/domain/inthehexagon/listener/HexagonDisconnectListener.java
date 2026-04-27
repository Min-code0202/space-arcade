package com.ssafy.be.domain.inthehexagon.listener;

import com.ssafy.be.domain.inthehexagon.service.InTheHexagonHandler;
import lombok.RequiredArgsConstructor;
import org.springframework.context.event.EventListener;
import org.springframework.stereotype.Component;
import org.springframework.web.socket.messaging.SessionDisconnectEvent;

@RequiredArgsConstructor
@Component
public class HexagonDisconnectListener {
    private final InTheHexagonHandler inTheHexagonHandler;

    @EventListener
    public void handleDisconnect(SessionDisconnectEvent event) {
        inTheHexagonHandler.handleDisconnect(event.getSessionId());
    }
}
