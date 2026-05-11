package com.ssafy.be.domain.rafall.listener;

import com.ssafy.be.domain.rafall.service.RaFallSocketService;
import lombok.RequiredArgsConstructor;
import org.springframework.context.event.EventListener;
import org.springframework.stereotype.Component;
import org.springframework.web.socket.messaging.SessionDisconnectEvent;

@RequiredArgsConstructor
@Component
public class RaFallDisconnectListener {
    private final RaFallSocketService plagueApothecarySocketService;

    @EventListener
    public void handleDisconnect(SessionDisconnectEvent event) {
        plagueApothecarySocketService.handleDisconnect(event.getSessionId());
    }
}
