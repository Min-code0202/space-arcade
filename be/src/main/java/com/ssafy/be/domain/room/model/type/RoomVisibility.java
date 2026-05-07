package com.ssafy.be.domain.room.model.type;

import lombok.RequiredArgsConstructor;

@RequiredArgsConstructor
public enum RoomVisibility {
    PUBLIC("공개"),
    PRIVATE("비공개");

    private final String description;
}
