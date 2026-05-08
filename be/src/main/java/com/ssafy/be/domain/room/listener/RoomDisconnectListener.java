package com.ssafy.be.domain.room.listener;

import com.ssafy.be.domain.room.scheduler.RoomLeaveScheduler;
import com.ssafy.be.domain.room.service.RoomService;
import com.ssafy.be.domain.room.service.RoomSessionRegistry;
import com.ssafy.be.global.websocket.dto.RoomPublishTask;
import com.ssafy.be.global.websocket.publisher.RoomPublisher;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.context.event.EventListener;
import org.springframework.stereotype.Component;
import org.springframework.web.socket.messaging.SessionDisconnectEvent;

import java.util.List;

/**
 * STOMP 세션 disconnect 시 grace period 후 leaveRoom 자동 호출.
 * 명시적 ROOM_LEAVE 메시지를 보내지 못한 케이스(창 닫기, 네트워크 단절)의 안전망이며,
 * 새로고침으로 곧바로 재연결되는 사용자는 RoomLeaveScheduler.cancel로 leave를 취소한다.
 *
 * 같은 (roomId, userId)에 다른 활성 세션이 있으면 멀티탭으로 간주하고 무시한다.
 */
@Slf4j
@RequiredArgsConstructor
@Component
public class RoomDisconnectListener {
    private static final int GRACE_PERIOD_SECONDS = 10;

    private final RoomSessionRegistry sessionRegistry;
    private final RoomLeaveScheduler leaveScheduler;
    private final RoomService roomService;
    private final RoomPublisher roomPublisher;

    @EventListener
    public void handleDisconnect(SessionDisconnectEvent event) {
        RoomSessionRegistry.SessionBinding binding = sessionRegistry.remove(event.getSessionId());
        if (binding == null) return;

        String roomId = binding.roomId();
        Long userId = binding.userId();

        if (sessionRegistry.hasActiveSession(roomId, userId)) {
            return;
        }

        leaveScheduler.schedule(userId, GRACE_PERIOD_SECONDS, () -> {
            try {
                List<RoomPublishTask> tasks = roomService.leaveRoom(roomId, userId);
                tasks.forEach(roomPublisher::publish);
            } catch (Exception e) {
                log.warn("RoomDisconnectListener leaveRoom 실패 roomId={} userId={}", roomId, userId, e);
            }
        });
    }
}
