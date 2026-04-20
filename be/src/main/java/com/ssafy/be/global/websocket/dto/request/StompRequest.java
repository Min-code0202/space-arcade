package com.ssafy.be.global.websocket.dto.request;

import com.ssafy.be.global.websocket.publisher.type.RoomEventType;
import lombok.Builder;

@Builder
public record StompRequest<T>(
        RoomEventType eventType,
        T payload
) {
}
