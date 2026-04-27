package com.ssafy.be.domain.wordmemory.handler;

import com.ssafy.be.domain.game.entity.type.GameType;
import com.ssafy.be.domain.wordmemory.service.WordMemoryHandler;
import com.ssafy.be.global.websocket.dto.request.StompRequest;
import com.ssafy.be.global.websocket.handler.GameEventHandler;
import com.ssafy.be.global.websocket.publisher.type.RoomEventType;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Component;

import java.security.Principal;

/**
 * 클라가 WORD_MEMORY_JOIN 송신 → WordMemoryHandler.onJoin 위임.
 * 페이로드 없음 (서버가 GuestRepository로 닉네임 조회).
 */
@Component
@RequiredArgsConstructor
public class WordMemoryJoinEventHandler implements GameEventHandler {

    private final WordMemoryHandler wordMemoryHandler;

    @Override
    public GameType getGameType() {
        return GameType.WORD_MEMORY;
    }

    @Override
    public RoomEventType getEventType() {
        return RoomEventType.WORD_MEMORY_JOIN;
    }

    @Override
    public void handle(StompRequest<?> request, String roomId, Principal principal) {
        wordMemoryHandler.onJoin(roomId, Long.parseLong(principal.getName()));
    }
}
