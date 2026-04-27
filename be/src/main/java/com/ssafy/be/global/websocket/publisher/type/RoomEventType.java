package com.ssafy.be.global.websocket.publisher.type;

import lombok.Getter;
import lombok.RequiredArgsConstructor;

@Getter
@RequiredArgsConstructor
public enum RoomEventType {
    // COMMON
    GAME_START("방 전체 게임 시작"),
    GAME_LOAD("게임 불러오기"),
    GAME_INTERMEDIATE_RANK("게임 중간 랭킹 전달"),
    GAME_END("게임 종료"),

    // MZ TYPING
    TYPING_START("타이핑 시작"),
    TYPING_END("타이핑 종료"),
    TYPING_SUBMIT("타이핑 제출"),
    TYPING_RESULT("타이핑 결과"),

    // CARROT RAID
    CARROT_READY("당근 레이드 준비"),
    CARROT_SCORE_UPDATE("당근 레이드 점수 갱신"),
    CARROT_END_MINIGAME("당근 레이드 종료"),

    // BLOSSOM
    BLOSSOM_JOIN("매화일섬 입장"),
    BLOSSOM_SCORE_UPDATE("매화일섬 점수 갱신"),
    BLOSSOM_END_MINIGAME("매화일섬 종료"),

    // BUBBLE BOOM
    BUBBLE_START("풍선터뜨리기 시작"),
    BUBBLE_SCORE_UPDATE("풍선터뜨리기 점수 갱신"),
    BUBBLE_END_MINIGAME("풍선터뜨리기 종료"),

    // MIRROR TYPING
    MIRROR_START("거울타자 시작"),
    MIRROR_SCORE_UPDATE("거울타자 점수 갱신"),
    MIRROR_END_MINIGAME("거울타자 종료"),
    ;

    private final String description;
}