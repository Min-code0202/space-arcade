package com.ssafy.be.domain.user.util;

/**
 * 게스트 닉네임 표기 규칙 — 사용자가 입력한 문자열 뒤에 {@code #}를 붙여 저장한다.
 */
public final class NicknameNormalizer {

    private NicknameNormalizer() {
    }

    /**
     * 앞뒤 공백 제거 후, 끝에 {@code #}가 없으면 한 번 붙인다.
     * 이미 {@code #}로 끝나면 그대로 둔다.
     */
    public static String withTrailingHash(String raw) {
        String t = raw.trim();
        if (t.isEmpty()) {
            throw new IllegalArgumentException("nickname must not be blank");
        }
        return t.endsWith("#") ? t : t + "#";
    }

    /**
     * {@link #withTrailingHash} 결과에서 마지막 단일 {@code #}만 제거한 stem (충돌 시 접미사 붙이기용).
     */
    public static String stemBeforeTrailingHash(String nicknameWithHash) {
        if (nicknameWithHash.length() >= 2 && nicknameWithHash.endsWith("#")) {
            return nicknameWithHash.substring(0, nicknameWithHash.length() - 1);
        }
        return nicknameWithHash;
    }
}
