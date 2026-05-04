package com.ssafy.be.domain.plagueapothecary.util;

public final class PlagueApothecaryRedisKeys {
    private static final String PREFIX = "plagueapothecary";

    private PlagueApothecaryRedisKeys() {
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
