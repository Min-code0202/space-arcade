package com.ssafy.be.domain.carrotraid.controller;

import com.ssafy.be.domain.carrotraid.dto.request.CarrotRaidSocketRequest;
import com.ssafy.be.domain.carrotraid.service.CarrotRaidSocketService;
import lombok.RequiredArgsConstructor;
import org.springframework.messaging.handler.annotation.DestinationVariable;
import org.springframework.messaging.handler.annotation.MessageMapping;
import org.springframework.messaging.simp.SimpMessageHeaderAccessor;
import org.springframework.stereotype.Controller;

import java.security.Principal;

@RequiredArgsConstructor
@Controller
public class CarrotRaidSocketController {
    private final CarrotRaidSocketService carrotRaidSocketService;

    @MessageMapping("/room/{roomId}/action")
    public void handle(
            CarrotRaidSocketRequest request,
            @DestinationVariable String roomId,
            Principal principal,
            SimpMessageHeaderAccessor headerAccessor
    ) {
        carrotRaidSocketService.handle(request, roomId, principal, headerAccessor.getSessionId());
    }
}
