package com.ssafy.be.domain.room.model.type;

import lombok.RequiredArgsConstructor;

@RequiredArgsConstructor
public enum ParticipantStatus {
    JOINED("참가중"),
    LEFT("세션 종료로 유예/퇴장 처리");

    private final String description;
}
