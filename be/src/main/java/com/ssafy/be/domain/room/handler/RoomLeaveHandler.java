package com.ssafy.be.domain.room.handler;

import com.ssafy.be.domain.room.service.RoomService;
import com.ssafy.be.global.websocket.dto.RoomPublishTask;
import com.ssafy.be.global.websocket.dto.request.StompRequest;
import com.ssafy.be.global.websocket.handler.RoomEventHandler;
import com.ssafy.be.global.websocket.publisher.RoomPublisher;
import com.ssafy.be.global.websocket.publisher.type.RoomEventType;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Component;

import java.security.Principal;
import java.util.List;

import static com.ssafy.be.global.websocket.publisher.type.RoomEventType.ROOM_LEAVE;

@RequiredArgsConstructor
@Component
public class RoomLeaveHandler implements RoomEventHandler {
    private final RoomService roomService;
    private final RoomPublisher roomPublisher;

    @Override
    public RoomEventType getEventType() {
        return ROOM_LEAVE;
    }

    @Override
    public void handle(StompRequest<?> request, String roomId, Principal principal) {
        List<RoomPublishTask> tasks=roomService.leaveRoom(roomId, Long.parseLong(principal.getName()));
        tasks.forEach(roomPublisher::publish);
    }
}
