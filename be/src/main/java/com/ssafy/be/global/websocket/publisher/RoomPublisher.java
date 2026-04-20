package com.ssafy.be.global.websocket.publisher;

import com.ssafy.be.global.infra.redis.service.RedisPubSubService;
import com.ssafy.be.global.websocket.dto.RoomPublishTask;
import com.ssafy.be.global.websocket.dto.response.StompResponse;
import com.ssafy.be.global.websocket.publisher.type.RoomEventType;
import lombok.RequiredArgsConstructor;
import org.springframework.messaging.simp.SimpMessagingTemplate;
import org.springframework.stereotype.Component;

@Component
@RequiredArgsConstructor
public class RoomPublisher {
    public static final String PUBLIC_CHANNEL = "/topic/room/";
    public static final String PRIVATE_CHANNEL = "/queue/private/";
    private final SimpMessagingTemplate messagingTemplate;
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

    private <T> void sendToUser(Long userId, RoomEventType eventType, T payload) {
        messagingTemplate.convertAndSendToUser(
                String.valueOf(userId),
                PRIVATE_CHANNEL,
                StompResponse.of(eventType, payload)
        );
    }
}