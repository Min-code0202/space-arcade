package com.ssafy.be.domain.mztyping.handler;

import com.ssafy.be.domain.game.entity.type.GameType;
import com.ssafy.be.domain.mztyping.dto.request.TypingSubmitRequest;
import com.ssafy.be.domain.mztyping.service.MzTypingHandler;
import com.ssafy.be.global.util.JsonConverter;
import com.ssafy.be.global.websocket.dto.request.StompRequest;
import com.ssafy.be.global.websocket.handler.GameEventHandler;
import com.ssafy.be.global.websocket.publisher.type.RoomEventType;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Component;

import java.security.Principal;

@RequiredArgsConstructor
@Component
public class TypingSubmitHandler implements GameEventHandler {
    private final MzTypingHandler mzTypingHandler;
    private final JsonConverter jsonConverter;

    @Override
    public GameType getGameType() {
        return GameType.MZ_TYPING;
    }

    @Override
    public RoomEventType getEventType() {
        return RoomEventType.TYPING_SUBMIT;
    }

    @Override
    public void handle(StompRequest<?> request, String roomId, Principal principal) {
        TypingSubmitRequest payload = jsonConverter.convert(request.payload(), TypingSubmitRequest.class);

        mzTypingHandler.submitTyping(payload, request.payload(), roomId, Long.parseLong(principal.getName()));
    }
}
