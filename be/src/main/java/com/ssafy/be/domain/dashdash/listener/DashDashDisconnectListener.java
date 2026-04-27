package com.ssafy.be.domain.dashdash.listener;

import com.ssafy.be.domain.dashdash.service.DashDashHandler;
import lombok.RequiredArgsConstructor;
import org.springframework.context.event.EventListener;
import org.springframework.stereotype.Component;
import org.springframework.web.socket.messaging.SessionDisconnectEvent;

@RequiredArgsConstructor
@Component
public class DashDashDisconnectListener {
    private final DashDashHandler dashDashHandler;

    @EventListener
    public void handleDisconnect(SessionDisconnectEvent event) {
        dashDashHandler.handleDisconnect(event.getSessionId());
    }
}
