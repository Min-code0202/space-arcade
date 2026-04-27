package com.ssafy.be.domain.game.entity.type;

import lombok.AccessLevel;
import lombok.Getter;
import lombok.RequiredArgsConstructor;

@Getter
@RequiredArgsConstructor(access = AccessLevel.PRIVATE)
public enum GameType {
    // 재유
    DASH_DASH("지오메트리st"),
    IN_THE_HEXAGON("슈퍼헥사곤st"),

    // 재민
    BUBBLE_BOOM("풍선터뜨리기"),
    SPEED_KEYBOARD("엇박자타자"),

    // 민재84
    BULLET_DODGE("총알 피하기"),
    WORD_MEMORY("단어 외우기"),

    // 민재08
    SWORD_TRAINING("화살표 게임"),

    // 효은
    CARROT_RAID("두더지게임"),
    PLUM_BLOSSOM_SLASH("매화일섬"),

    // 채윤
    DRAWING("그림 유사도 게임"),
    MZ_TYPING("MZ 타자 배틀"),

    // 추가
    MIRROR_TYPING("거울 타자"),
    ;

    private final String value;
}