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

    // DASH DASH
    DASH_DASH_READY("지오메트리 준비"),
    DASH_DASH_SCORE_UPDATE("지오메트리 점수 갱신"),
    DASH_DASH_END_MINIGAME("지오메트리 종료"),

    // IN THE HEXAGON
    IN_THE_HEXAGON_READY("슈퍼헥사곤 준비"),
    IN_THE_HEXAGON_SCORE_UPDATE("슈퍼헥사곤 점수 갱신"),
    IN_THE_HEXAGON_END_MINIGAME("슈퍼헥사곤 종료"),
    ;

    private final String description;
}