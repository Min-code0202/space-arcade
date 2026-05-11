package com.ssafy.be.domain.drawing.util;

import lombok.AccessLevel;
import lombok.NoArgsConstructor;

@NoArgsConstructor(access = AccessLevel.PRIVATE)
public class DrawingRedisKeys {
    private static final String ROOM = "room:";
    private static final String GAMES = ":games";
    private static final String DRAWING = ":drawing";
    private static final String ROUND = ":round";
    private static final String SUBMITTED = ":submitted:";
    /** 사용자별 제출 JSON을 Redis Hash로 저장 — 라운드별 분리. */
    private static final String SUBMISSION_HASH = ":submission";

    public static String getRoundKey(String roomId) {
        return ROOM + roomId + GAMES + DRAWING + ROUND;
    }

    public static String getSubmittedKey(String roomId, int roundNumber) {
        return ROOM + roomId + GAMES + DRAWING + SUBMITTED + roundNumber;
    }

    public static String getSubmissionsKey(String roomId, int roundNumber) {
        return ROOM + roomId + GAMES + DRAWING + ROUND + ":" + roundNumber + SUBMISSION_HASH;
    }
}
