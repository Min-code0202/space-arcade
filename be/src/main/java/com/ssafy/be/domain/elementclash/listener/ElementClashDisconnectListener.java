package com.ssafy.be.domain.elementclash.listener;

import com.ssafy.be.domain.elementclash.service.ElementClashSocketService;
import lombok.RequiredArgsConstructor;
import org.springframework.context.event.EventListener;
import org.springframework.stereotype.Component;
import org.springframework.web.socket.messaging.SessionDisconnectEvent;

@RequiredArgsConstructor
@Component
public class ElementClashDisconnectListener {
    private final ElementClashSocketService elementClashSocketService;

    @EventListener
    public void handleDisconnect(SessionDisconnectEvent event) {
        elementClashSocketService.handleDisconnect(event.getSessionId());
    }
}
