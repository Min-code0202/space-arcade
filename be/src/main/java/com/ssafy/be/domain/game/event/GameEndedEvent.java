package com.ssafy.be.domain.game.event;

import lombok.Getter;

public record GameEndedEvent(
        String roomId
) {
}
