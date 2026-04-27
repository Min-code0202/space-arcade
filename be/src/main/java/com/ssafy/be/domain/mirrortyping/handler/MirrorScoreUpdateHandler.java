package com.ssafy.be.domain.mirrortyping.handler;

import com.ssafy.be.domain.game.entity.type.GameType;
import com.ssafy.be.domain.mirrortyping.dto.request.MirrorScoreUpdateRequest;
import com.ssafy.be.domain.mirrortyping.service.MirrorTypingHandler;
import com.ssafy.be.global.util.JsonConverter;
import com.ssafy.be.global.websocket.dto.request.StompRequest;
import com.ssafy.be.global.websocket.handler.GameEventHandler;
import com.ssafy.be.global.websocket.publisher.type.RoomEventType;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Component;

import java.security.Principal;

@RequiredArgsConstructor
@Component
public class MirrorScoreUpdateHandler implements GameEventHandler {
    private final MirrorTypingHandler mirrorTypingHandler;
    private final JsonConverter jsonConverter;

    @Override
    public GameType getGameType() {
        return GameType.MIRROR_TYPING;
    }

    @Override
    public RoomEventType getEventType() {
        return RoomEventType.MIRROR_SCORE_UPDATE;
    }

    @Override
    public void handle(StompRequest<?> request, String roomId, Principal principal) {
        MirrorScoreUpdateRequest payload = jsonConverter.convert(request.payload(), MirrorScoreUpdateRequest.class);

        mirrorTypingHandler.applyScoreDelta(roomId, Long.parseLong(principal.getName()), payload.delta());
    }
}
