package com.ssafy.be.global.websocket.controller;

import com.ssafy.be.global.websocket.dto.request.StompRequest;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.messaging.handler.annotation.DestinationVariable;
import org.springframework.messaging.handler.annotation.MessageMapping;
import org.springframework.stereotype.Controller;

import java.security.Principal;

@Slf4j
@RequiredArgsConstructor
@Controller
public class RoomSocketController {
    private final RoomEventDispatcher dispatcher;

    @MessageMapping("/room/{roomId}")
    public void handleMeetingEvent(StompRequest<?> request, @DestinationVariable String roomId, Principal principal) {
        dispatcher.dispatch(request, roomId, principal);
    }
}
