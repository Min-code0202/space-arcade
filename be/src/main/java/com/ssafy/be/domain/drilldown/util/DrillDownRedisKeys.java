package com.ssafy.be.domain.drilldown.util;

public final class DrillDownRedisKeys {
    private static final String PREFIX = "drilldown";

    private DrillDownRedisKeys() {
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
