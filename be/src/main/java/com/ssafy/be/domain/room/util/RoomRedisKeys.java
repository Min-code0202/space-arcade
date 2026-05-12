package com.ssafy.be.domain.room.util;

import lombok.AccessLevel;
import lombok.NoArgsConstructor;

@NoArgsConstructor(access = AccessLevel.PRIVATE)
public class RoomRedisKeys {
    private static final String ROOM = "room:";
    private static final String ROOM_LIST = "rooms:list";
    private static final String GAMES = ":games";
    private static final String PARTICIPANT = ":participant:";
    private static final String PARTICIPANT_ORDER = ":participant-order";
    private static final String TOTAL_SCORES = ":total-scores";
    private static final String JOIN_COUNT = ":join-count";
    private static final String UNIQUE_USERS = ":unique-users";
    private static final String MAX_CONCURRENT = ":max-concurrent";

    public static String getRoomListKey() {
        return ROOM_LIST;
    }

    public static String getRoomKey(String roomId) {
        return ROOM + roomId;
    }

    public static String getRoomGamesKey(String roomId) {
        return ROOM + roomId + GAMES;
    }

    public static String getRoomParticipantKey(String roomId, Long userId) {
        return ROOM + roomId + PARTICIPANT + userId;
    }

    public static String getRoomParticipantKeyPattern(String roomId) {
        return ROOM + roomId + PARTICIPANT + "*";
    }

    public static String getRoomParticipantOrderKey(String roomId) {
        return ROOM + roomId + PARTICIPANT_ORDER;
    }

    public static String getTotalScoresKey(String roomId) {
        return ROOM + roomId + TOTAL_SCORES;
    }

    public static String getRoomJoinCountKey(String roomId) {
        return ROOM + roomId + JOIN_COUNT;
    }

    public static String getRoomUniqueUsersKey(String roomId) {
        return ROOM + roomId + UNIQUE_USERS;
    }

    public static String getRoomMaxConcurrentKey(String roomId) {
        return ROOM + roomId + MAX_CONCURRENT;
    }
}
