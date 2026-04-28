package com.ssafy.be.domain.game.event;

import lombok.Getter;

@Getter
public record GameEndedEvent(
        String roomId
) {
}
