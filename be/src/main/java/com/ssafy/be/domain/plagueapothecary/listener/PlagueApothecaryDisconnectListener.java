package com.ssafy.be.domain.plagueapothecary.listener;

import com.ssafy.be.domain.plagueapothecary.service.PlagueApothecarySocketService;
import lombok.RequiredArgsConstructor;
import org.springframework.context.event.EventListener;
import org.springframework.stereotype.Component;
import org.springframework.web.socket.messaging.SessionDisconnectEvent;

@RequiredArgsConstructor
@Component
public class PlagueApothecaryDisconnectListener {
    private final PlagueApothecarySocketService plagueApothecarySocketService;

    @EventListener
    public void handleDisconnect(SessionDisconnectEvent event) {
        plagueApothecarySocketService.handleDisconnect(event.getSessionId());
    }
}
