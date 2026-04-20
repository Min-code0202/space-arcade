package com.ssafy.be.global.websocket.dto;

import com.ssafy.be.global.websocket.publisher.type.DestType;
import com.ssafy.be.global.websocket.publisher.type.RoomEventType;
import lombok.Builder;

@Builder
public record RoomPublishTask<T>(
        DestType destType,
        RoomEventType eventType,
        String roomId,
        Long userId,
        T payload
) {
    public static <T> RoomPublishTask of(DestType destType, RoomEventType eventType, String roomId, Long userId, T payload) {
        return RoomPublishTask.builder()
                .destType(destType)
                .eventType(eventType)
                .roomId(roomId)
                .userId(userId)
                .payload(payload)
                .build();
    }
}