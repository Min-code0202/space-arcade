package com.ssafy.be.domain.room.model.type;

import lombok.RequiredArgsConstructor;

@RequiredArgsConstructor
public enum RoomStatus {
    WAITING("대기중"),
    PLAYING("진행중"),
    ENDED("종료");

    private final String description;
}
