package com.ssafy.be.domain.bubbleboom.handler;

import com.ssafy.be.domain.bubbleboom.dto.request.BubbleScoreUpdateRequest;
import com.ssafy.be.domain.bubbleboom.service.BubbleBoomHandler;
import com.ssafy.be.domain.game.entity.type.GameType;
import com.ssafy.be.global.util.JsonConverter;
import com.ssafy.be.global.websocket.dto.request.StompRequest;
import com.ssafy.be.global.websocket.handler.GameEventHandler;
import com.ssafy.be.global.websocket.publisher.type.RoomEventType;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Component;

import java.security.Principal;

@RequiredArgsConstructor
@Component
public class BubbleScoreUpdateHandler implements GameEventHandler {
    private final BubbleBoomHandler bubbleBoomHandler;
    private final JsonConverter jsonConverter;

    @Override
    public GameType getGameType() {
        return GameType.BUBBLE_BOOM;
    }

    @Override
    public RoomEventType getEventType() {
        return RoomEventType.BUBBLE_SCORE_UPDATE;
    }

    @Override
    public void handle(StompRequest<?> request, String roomId, Principal principal) {
        BubbleScoreUpdateRequest payload = jsonConverter.convert(request.payload(), BubbleScoreUpdateRequest.class);

        bubbleBoomHandler.applyScoreDelta(roomId, Long.parseLong(principal.getName()), payload.delta());
    }
}
