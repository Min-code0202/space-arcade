package com.ssafy.be.global.websocket.publisher;

import com.ssafy.be.global.infra.redis.service.RedisPubSubService;
import com.ssafy.be.global.websocket.dto.RoomPublishTask;
import com.ssafy.be.global.websocket.dto.response.StompResponse;
import com.ssafy.be.global.websocket.publisher.type.RoomEventType;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Component;

@Component
@RequiredArgsConstructor
public class RoomPublisher {
    public static final String PUBLIC_CHANNEL = "/topic/room/";
    public static final String PRIVATE_DESTINATION = "/queue/private";

    private final RedisPubSubService redisPubSubService;

    public <T> void publish(RoomPublishTask<T> task) {
        switch (task.destType()) {
            case BROADCAST -> broadcast(task.roomId(), task.eventType(), task.payload());
            case PRIVATE -> sendToUser(task.userId(), task.eventType(), task.payload());
        }
    }

    private <T> void broadcast(String roomId, RoomEventType eventType, T payload) {
        redisPubSubService.publish(
                PUBLIC_CHANNEL + roomId,
                StompResponse.of(eventType, payload)
        );
    }

    /**
     * Cross-server PRIVATE 라우팅 — Redis pub/sub fan-out으로 모든 BE가 envelope을 받고
     * 각자 convertAndSendToUser 호출. user session이 있는 BE만 실제 클라이언트에 전달,
     * 나머지는 destination resolve 실패로 no-op. 로드밸런싱 환경에서 user가 어느 BE에 있든
     * 정확히 1번 전달 보장.
     *
     * 이전엔 SimpMessagingTemplate.convertAndSendToUser 직접 호출 → 호출 BE의 클라이언트에만
     * 전달되어 다른 BE로 라우팅된 user에게는 메시지 유실되던 버그.
     */
    private <T> void sendToUser(Long userId, RoomEventType eventType, T payload) {
        redisPubSubService.publishPrivate(
                String.valueOf(userId),
                PRIVATE_DESTINATION,
                StompResponse.of(eventType, payload)
        );
    }
}
