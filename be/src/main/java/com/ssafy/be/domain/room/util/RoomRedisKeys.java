package com.ssafy.be.domain.room.util;

import lombok.AccessLevel;
import lombok.NoArgsConstructor;

@NoArgsConstructor(access = AccessLevel.PRIVATE)
public class RoomRedisKeys {
    private static final String ROOM = "room:";

    public static String getRoomKey(String roomId) {
        return ROOM + roomId;
    }
}
