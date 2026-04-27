package com.ssafy.be.domain.bubbleboom.handler;

import com.ssafy.be.domain.bubbleboom.dto.request.BubbleEndMinigameRequest;
import com.ssafy.be.domain.bubbleboom.service.BubbleBoomHandler;
import com.ssafy.be.domain.game.entity.type.GameType;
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
public class BubbleEndMinigameHandler implements GameEventHandler {
    private final BubbleBoomHandler bubbleBoomHandler;
    private final RoomRepository roomRepository;
    private final JsonConverter jsonConverter;

    @Override
    public GameType getGameType() {
        return GameType.BUBBLE_BOOM;
    }

    @Override
    public RoomEventType getEventType() {
        return RoomEventType.BUBBLE_END_MINIGAME;
    }

    @Override
    public void handle(StompRequest<?> request, String roomId, Principal principal) {
        BubbleEndMinigameRequest payload = jsonConverter.convert(request.payload(), BubbleEndMinigameRequest.class);

        Room room = roomRepository.findById(roomId)
                .orElseThrow(() -> new WebSocketException(RoomErrorType.ROOM_NOT_FOUND));

        bubbleBoomHandler.applyEnd(room, Long.parseLong(principal.getName()), payload);
    }
}
