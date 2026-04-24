package com.ssafy.be.domain.blossomslash.util;

public final class BlossomSlashRedisKeys {
    private static final String PREFIX = "blossomslash";

    private BlossomSlashRedisKeys() {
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
