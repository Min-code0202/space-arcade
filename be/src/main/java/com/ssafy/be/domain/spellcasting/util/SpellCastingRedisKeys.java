package com.ssafy.be.domain.spellcasting.util;

import lombok.AccessLevel;
import lombok.NoArgsConstructor;

@NoArgsConstructor(access = AccessLevel.PRIVATE)
public final class SpellCastingRedisKeys {
    private static final String PREFIX = "spellcasting:room:";
    private static final String MATCH = ":match";

    public static String getMatchKey(String roomId) {
        return PREFIX + roomId + MATCH;
    }
}
