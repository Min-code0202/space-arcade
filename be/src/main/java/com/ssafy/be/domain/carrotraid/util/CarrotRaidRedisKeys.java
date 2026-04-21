package com.ssafy.be.domain.carrotraid.util;

import lombok.AccessLevel;
import lombok.NoArgsConstructor;

@NoArgsConstructor(access = AccessLevel.PRIVATE)
public final class CarrotRaidRedisKeys {
    private static final String PREFIX = "carrotraid:room:";
    private static final String MATCH = ":match";
    private static final String PLAYER = ":player:";

    public static String getMatchKey(String roomId) {
        return PREFIX + roomId + MATCH;
    }

    public static String getPlayerKey(String roomId, Long userId) {
        return PREFIX + roomId + PLAYER + userId;
    }

    public static String getPlayerKeyPattern(String roomId) {
        return PREFIX + roomId + PLAYER + "*";
    }
}
