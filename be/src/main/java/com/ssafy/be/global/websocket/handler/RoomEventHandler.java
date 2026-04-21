package com.ssafy.be.global.websocket.handler;

import com.ssafy.be.global.websocket.dto.request.StompRequest;
import com.ssafy.be.global.websocket.publisher.type.RoomEventType;

import java.security.Principal;

// 공통 방 이벤트
public interface RoomEventHandler {

    RoomEventType getEventType();

    void handle(StompRequest<?> request, String roomId, Principal principal);
}