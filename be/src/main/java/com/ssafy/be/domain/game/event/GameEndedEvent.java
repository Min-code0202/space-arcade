package com.ssafy.be.domain.game.event;


public record GameEndedEvent(
        String roomId
) {
}
