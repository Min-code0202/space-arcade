package com.ssafy.be.global.websocket.dto.response;

import com.ssafy.be.global.websocket.publisher.type.RoomEventType;
import lombok.Builder;

@Builder
public record StompResponse<T>(
        RoomEventType eventType,
        T payload
) {
    public static <T> StompResponse of(RoomEventType eventType, T payload) {
        return StompResponse.builder()
                .eventType(eventType)
                .payload(payload)
                .build();
    }
}
