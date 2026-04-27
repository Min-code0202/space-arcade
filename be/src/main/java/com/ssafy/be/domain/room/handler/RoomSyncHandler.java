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

import static com.ssafy.be.global.websocket.publisher.type.RoomEventType.ROOM_SYNC;

@RequiredArgsConstructor
@Component
public class RoomSyncHandler implements RoomEventHandler {
    private final RoomService roomService;
    private final RoomPublisher roomPublisher;

    @Override
    public RoomEventType getEventType() {
        return ROOM_SYNC;
    }

    @Override
    public void handle(StompRequest<?> request, String roomId, Principal principal) {
        RoomPublishTask task = roomService.syncRoom(roomId, Long.parseLong(principal.getName()));
        roomPublisher.publish(task);
    }
}
