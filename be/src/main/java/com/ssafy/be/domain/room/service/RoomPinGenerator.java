package com.ssafy.be.domain.room.service;

import org.springframework.stereotype.Component;

import java.security.SecureRandom;

@Component
public class RoomPinGenerator {

    private static final String LETTERS = "ABCDEFGHJKLMNPQRSTUVWXYZ";
    private static final String DIGITS = "23456789";

    private final SecureRandom random = new SecureRandom();

    /**
     * 6자리 영숫자 코드 (대문자 + 숫자 혼합, O/0·I/1 제외 후 셔플).
     */
    public String generate() {
        StringBuilder pick = new StringBuilder(6);
        for (int i = 0; i < 3; i++) {
            pick.append(LETTERS.charAt(random.nextInt(LETTERS.length())));
        }
        for (int i = 0; i < 3; i++) {
            pick.append(DIGITS.charAt(random.nextInt(DIGITS.length())));
        }
        return shuffle(pick.toString());
    }

    private String shuffle(String s) {
        char[] chars = s.toCharArray();
        for (int i = chars.length - 1; i > 0; i--) {
            int j = random.nextInt(i + 1);
            char t = chars[i];
            chars[i] = chars[j];
            chars[j] = t;
        }
        return new String(chars);
    }
}
