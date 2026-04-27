package com.ssafy.be.domain.bubbleboom.util;

import lombok.AccessLevel;
import lombok.NoArgsConstructor;

@NoArgsConstructor(access = AccessLevel.PRIVATE)
public class BubbleBoomRedisKeys {
    private static final String ROOM = "room:";
    private static final String GAMES = ":games";
    private static final String BUBBLE_BOOM = ":bubble-boom";
    private static final String SESSION = ":session";
    private static final String SUBMITTED = ":submitted";
    private static final String SCORES = ":scores";

    public static String getSessionKey(String roomId) {
        return ROOM + roomId + GAMES + BUBBLE_BOOM + SESSION;
    }

    public static String getSubmittedKey(String roomId) {
        return ROOM + roomId + GAMES + BUBBLE_BOOM + SUBMITTED;
    }

    public static String getScoresKey(String roomId) {
        return ROOM + roomId + GAMES + BUBBLE_BOOM + SCORES;
    }
}
