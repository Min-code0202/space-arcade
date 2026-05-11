package com.ssafy.be.domain.rafall.util;

public final class RaFallRedisKeys {
    private static final String PREFIX = "rafall";

    private RaFallRedisKeys() {
    }

    public static String getMatchKey(String roomId) {
        return PREFIX + ":match:" + roomId;
    }

    public static String getPlayerKey(String roomId, Long userId) {
        return PREFIX + ":player:" + roomId + ":" + userId;
    }

    public static String getPlayerKeyPattern(String roomId) {
        return PREFIX + ":player:" + roomId + ":*";
    }
}
