package com.ssafy.be.domain.mirrortyping.handler;

import com.ssafy.be.domain.game.entity.type.GameType;
import com.ssafy.be.domain.mirrortyping.dto.request.MirrorEndMinigameRequest;
import com.ssafy.be.domain.mirrortyping.service.MirrorTypingHandler;
import com.ssafy.be.domain.room.exception.RoomErrorType;
import com.ssafy.be.domain.room.model.Room;
import com.ssafy.be.domain.room.repository.RoomRepository;
import com.ssafy.be.global.util.JsonConverter;
import com.ssafy.be.global.websocket.dto.request.StompRequest;
import com.ssafy.be.global.websocket.exception.WebSocketException;
import com.ssafy.be.global.websocket.handler.GameEventHandler;
import com.ssafy.be.global.websocket.publisher.type.RoomEventType;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Component;

import java.security.Principal;

@RequiredArgsConstructor
@Component
public class MirrorEndMinigameHandler implements GameEventHandler {
    private final MirrorTypingHandler mirrorTypingHandler;
    private final RoomRepository roomRepository;
    private final JsonConverter jsonConverter;

    @Override
    public GameType getGameType() {
        return GameType.MIRROR_TYPING;
    }

    @Override
    public RoomEventType getEventType() {
        return RoomEventType.MIRROR_END_MINIGAME;
    }

    @Override
    public void handle(StompRequest<?> request, String roomId, Principal principal) {
        MirrorEndMinigameRequest payload = jsonConverter.convert(request.payload(), MirrorEndMinigameRequest.class);

        Room room = roomRepository.findById(roomId)
                .orElseThrow(() -> new WebSocketException(RoomErrorType.ROOM_NOT_FOUND));

        mirrorTypingHandler.applyEnd(room, Long.parseLong(principal.getName()), payload);
    }
}
