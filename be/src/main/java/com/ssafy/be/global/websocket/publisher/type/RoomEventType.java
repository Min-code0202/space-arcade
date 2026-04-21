package com.ssafy.be.global.websocket.publisher.type;

import lombok.Getter;
import lombok.RequiredArgsConstructor;

@Getter
@RequiredArgsConstructor
public enum RoomEventType {
    ROOM_JOINED("ROOM_JOINED", "방 참가"),
    CARROT_READY("CARROT_READY", "당근 레이드 준비"),
    CARROT_SCORE_UPDATE("CARROT_SCORE_UPDATE", "당근 레이드 점수 갱신"),
    CARROT_END_MINIGAME("CARROT_END_MINIGAME", "당근 레이드 종료"),
    BLOSSOM_JOIN("BLOSSOM_JOIN", "매화일섬 입장"),
    BLOSSOM_SCORE_UPDATE("BLOSSOM_SCORE_UPDATE", "매화일섬 점수 갱신"),
    BLOSSOM_END_MINIGAME("BLOSSOM_END_MINIGAME", "매화일섬 종료"),
    GAME_START("게임 시작")
    ;

    private final String type;
    private final String description;

    public String type() {
        return type;
    }

    public String description() {
        return description;
    }
}
