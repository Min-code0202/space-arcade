package com.ssafy.be.domain.carrotraid.listener;

import com.ssafy.be.domain.carrotraid.service.CarrotRaidSocketService;
import lombok.RequiredArgsConstructor;
import org.springframework.context.event.EventListener;
import org.springframework.stereotype.Component;
import org.springframework.web.socket.messaging.SessionDisconnectEvent;

@RequiredArgsConstructor
@Component
public class CarrotRaidDisconnectListener {
    private final CarrotRaidSocketService carrotRaidSocketService;

    @EventListener
    public void handleDisconnect(SessionDisconnectEvent event) {
        carrotRaidSocketService.handleDisconnect(event.getSessionId());
    }
}
