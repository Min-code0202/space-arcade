package com.ssafy.be.domain.blossomslash.listener;

import com.ssafy.be.domain.blossomslash.service.BlossomSlashSocketService;
import lombok.RequiredArgsConstructor;
import org.springframework.context.event.EventListener;
import org.springframework.stereotype.Component;
import org.springframework.web.socket.messaging.SessionDisconnectEvent;

@RequiredArgsConstructor
@Component
public class BlossomSlashDisconnectListener {
    private final BlossomSlashSocketService blossomSlashSocketService;

    @EventListener
    public void handleDisconnect(SessionDisconnectEvent event) {
        blossomSlashSocketService.handleDisconnect(event.getSessionId());
    }
}
