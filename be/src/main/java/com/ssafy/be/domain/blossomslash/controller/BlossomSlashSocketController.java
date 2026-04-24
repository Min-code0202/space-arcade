package com.ssafy.be.domain.blossomslash.controller;

import com.ssafy.be.domain.blossomslash.dto.request.BlossomSlashSocketRequest;
import com.ssafy.be.domain.blossomslash.service.BlossomSlashSocketService;
import lombok.RequiredArgsConstructor;
import org.springframework.messaging.handler.annotation.DestinationVariable;
import org.springframework.messaging.handler.annotation.MessageMapping;
import org.springframework.messaging.simp.SimpMessageHeaderAccessor;
import org.springframework.stereotype.Controller;

import java.security.Principal;

@RequiredArgsConstructor
@Controller
public class BlossomSlashSocketController {
    private final BlossomSlashSocketService blossomSlashSocketService;

    @MessageMapping("/room/{roomId}/action")
    public void handle(
            BlossomSlashSocketRequest request,
            @DestinationVariable String roomId,
            Principal principal,
            SimpMessageHeaderAccessor headerAccessor
    ) {
        blossomSlashSocketService.handle(request, roomId, principal, headerAccessor.getSessionId());
    }
}
