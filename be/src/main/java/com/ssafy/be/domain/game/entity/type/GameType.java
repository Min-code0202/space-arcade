package com.ssafy.be.domain.game.entity.type;

import lombok.AccessLevel;
import lombok.Getter;
import lombok.RequiredArgsConstructor;

@Getter
@RequiredArgsConstructor(access = AccessLevel.PRIVATE)
public enum GameType {
    // 재유
    DASH_DASH("대쉬대쉬"),
    IN_THE_HEXAGON("인더헥사곤"),
    PLAGUE_APOTHECARY("역병 약제사"),
    RA_FALL("라 떨구기"),

    // 재민
    BUBBLE_BOOM("풍선터뜨리기"),
    MIRROR_TYPING("거울 타자"),

    // 민재84
    BULLET_DODGE("총알 피하기"),
    WORD_MEMORY("단어 외우기"),

    // 민재08
    SPELL_CASTING("마법 영창"),

    // 효은
    CARROT_RAID("두더지게임"),
    PLUM_BLOSSOM_SLASH("매화일섬"),
    FROG_HOP("개굴개굴 점핑"),

    // 채윤
    DRAWING("그림 유사도 게임"),
    MZ_TYPING("MZ 타자 배틀"),
    ELEMENT_CLASH("원소팡"),

    // DRILL DOWN
    DRILL_DOWN("드릴 다운"),

    ;

    private final String value;
}