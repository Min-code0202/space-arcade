package com.ssafy.be.domain.froghop.listener;

import com.ssafy.be.domain.froghop.service.FrogHopSocketService;
import lombok.RequiredArgsConstructor;
import org.springframework.context.event.EventListener;
import org.springframework.stereotype.Component;
import org.springframework.web.socket.messaging.SessionDisconnectEvent;

@RequiredArgsConstructor
@Component
public class FrogHopDisconnectListener {
    private final FrogHopSocketService frogHopSocketService;

    @EventListener
    public void handleDisconnect(SessionDisconnectEvent event) {
        frogHopSocketService.handleDisconnect(event.getSessionId());
    }
}
