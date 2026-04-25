package com.ssafy.be.domain.game.event;

import lombok.Getter;
import lombok.RequiredArgsConstructor;

@Getter
@RequiredArgsConstructor
public class GameEndedEvent {
    private final String roomId;
}
