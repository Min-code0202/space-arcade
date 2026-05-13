package com.ssafy.be.domain.spellcasting.util;

import lombok.AccessLevel;
import lombok.NoArgsConstructor;

@NoArgsConstructor(access = AccessLevel.PRIVATE)
public final class SpellCastingRedisKeys {
    private static final String PREFIX = "spellcasting:room:";
    private static final String MATCH = ":match";
    private static final String PARTICIPANTS = ":participants";
    private static final String TICK_LOCK = ":tick_lock";

    /** 활성 세션 roomId Set. 모든 BE 인스턴스가 공유 — broadcaster가 매 tick에 읽음. */
    private static final String ACTIVE_SESSIONS = "spellcasting:active_sessions";

    public static String getMatchKey(String roomId) {
        return PREFIX + roomId + MATCH;
    }

    public static String getActiveSessionsKey() {
        return ACTIVE_SESSIONS;
    }

    /** 세션에 JOIN한 userId Set. 매 tick에 SMEMBERS로 읽어 개인화 랭킹 push. */
    public static String getParticipantsKey(String roomId) {
        return PREFIX + roomId + PARTICIPANTS;
    }

    /**
     * tick lock — SETNX EX로 멀티 인스턴스 중복 push 방지.
     * lock TTL은 tick interval(500ms)보다 짧게 두어 lock holder가 죽어도 다음 tick에 다른 BE가 인계.
     */
    public static String getTickLockKey(String roomId) {
        return PREFIX + roomId + TICK_LOCK;
    }
}
