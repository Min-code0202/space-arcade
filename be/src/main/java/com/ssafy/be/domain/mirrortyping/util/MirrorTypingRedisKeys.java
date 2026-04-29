package com.ssafy.be.domain.mirrortyping.util;

import lombok.AccessLevel;
import lombok.NoArgsConstructor;

@NoArgsConstructor(access = AccessLevel.PRIVATE)
public class MirrorTypingRedisKeys {
    private static final String ROOM = "room:";
    private static final String GAMES = ":games";
    private static final String MIRROR_TYPING = ":mirror-typing";
    private static final String SESSION = ":session";
    private static final String SUBMITTED = ":submitted";
    private static final String SCORES = ":scores";

    public static String getSessionKey(String roomId) {
        return ROOM + roomId + GAMES + MIRROR_TYPING + SESSION;
    }

    public static String getSubmittedKey(String roomId) {
        return ROOM + roomId + GAMES + MIRROR_TYPING + SUBMITTED;
    }

    public static String getScoresKey(String roomId) {
        return ROOM + roomId + GAMES + MIRROR_TYPING + SCORES;
    }
}
