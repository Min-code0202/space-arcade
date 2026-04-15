package com.ssafy.be.domain.user.util;

import lombok.AccessLevel;
import lombok.NoArgsConstructor;

@NoArgsConstructor(access = AccessLevel.PRIVATE)
public final class UserRedisKeys {
    private static final String GUEST = "guest:";
    private static final String NICKNAME = "nickname:";

    public static String getGuestKey(Long userId) {
        return GUEST + userId;
    }

    public static String getGuestNicknameKey(String nickname) {
        return GUEST + NICKNAME + nickname;
    }
}