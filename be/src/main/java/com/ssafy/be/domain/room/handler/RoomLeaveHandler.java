package com.ssafy.be.domain.room.handler;

import com.ssafy.be.domain.room.scheduler.RoomLeaveScheduler;
import com.ssafy.be.domain.room.service.RoomService;
import com.ssafy.be.domain.room.service.RoomSessionRegistry;
import com.ssafy.be.global.websocket.dto.RoomPublishTask;
import com.ssafy.be.global.websocket.dto.request.StompRequest;
import com.ssafy.be.global.websocket.handler.RoomEventHandler;
import com.ssafy.be.global.websocket.publisher.RoomPublisher;
import com.ssafy.be.global.websocket.publisher.type.RoomEventType;
import lombok.RequiredArgsConstructor;
import org.springframework.messaging.simp.SimpAttributes;
import org.springframework.messaging.simp.SimpAttributesContextHolder;
import org.springframework.stereotype.Component;

import java.security.Principal;
import java.util.List;

import static com.ssafy.be.global.websocket.publisher.type.RoomEventType.ROOM_LEAVE;

@RequiredArgsConstructor
@Component
public class RoomLeaveHandler implements RoomEventHandler {
    private final RoomService roomService;
    private final RoomPublisher roomPublisher;
    private final RoomSessionRegistry sessionRegistry;
    private final RoomLeaveScheduler leaveScheduler;

    @Override
    public RoomEventType getEventType() {
        return ROOM_LEAVE;
    }

    @Override
    public void handle(StompRequest<?> request, String roomId, Principal principal) {
        Long userId = Long.parseLong(principal.getName());

        // 명시적 leave는 즉시 처리 — disconnect 안전망(grace period)이 있더라도 cancel하고 우선 실행
        leaveScheduler.cancel(userId);
        try {
            SimpAttributes attributes = SimpAttributesContextHolder.currentAttributes();
            sessionRegistry.remove(attributes.getSessionId());
        } catch (IllegalStateException ignored) {
            // STOMP 컨텍스트 외부 — 무시
        }

        List<RoomPublishTask> tasks = roomService.leaveRoom(roomId, userId);
        tasks.forEach(roomPublisher::publish);
    }
}
