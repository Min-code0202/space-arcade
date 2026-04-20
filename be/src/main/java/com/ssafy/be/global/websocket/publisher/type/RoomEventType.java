package com.ssafy.be.global.websocket.publisher.type;

import lombok.RequiredArgsConstructor;

@RequiredArgsConstructor
public enum RoomEventType {
    ROOM_JOINED("ROOM_JOINED", "방 참가"),
    ;

    private final String type;
    private final String description;

    public String type() {
        return type;
    }

    public String description() {
        return description;
    }
}
