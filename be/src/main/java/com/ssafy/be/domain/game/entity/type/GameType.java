package com.ssafy.be.domain.game.entity.type;

import lombok.AccessLevel;
import lombok.Getter;
import lombok.RequiredArgsConstructor;

@Getter
@RequiredArgsConstructor(access = AccessLevel.PRIVATE)
public enum GameType {
    DRAWING_MATCH("그림 유사도 배틀"),
    ;

    private final String value;
}
