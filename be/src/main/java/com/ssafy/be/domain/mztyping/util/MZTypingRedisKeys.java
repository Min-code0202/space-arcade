package com.ssafy.be.domain.mztyping.util;

import lombok.AccessLevel;
import lombok.NoArgsConstructor;

@NoArgsConstructor(access = AccessLevel.PRIVATE)
public class MZTypingRedisKeys {
    private static final String ROOM = "room:";
    private static final String GAMES = ":games";
    private static final String MZ_TYPING = ":mz-typing";
    private static final String ROUND = ":round";
    private static final String SUBMITTED = ":submitted:";
    private static final String SUBMISSIONS = ":submissions";

    public static String getRoundKey(String roomId) {
        return ROOM + roomId + GAMES + MZ_TYPING + ROUND;
    }

    public static String getSubmittedKey(String roomId, int roundNumber) {
        return ROOM + roomId + GAMES + MZ_TYPING + SUBMITTED + roundNumber;
    }

    public static String getSubmissionsKey(String roomId, int roundNumber) {
        return ROOM + roomId + GAMES + MZ_TYPING + ROUND + ":" + roundNumber + SUBMISSIONS;
    }
}
