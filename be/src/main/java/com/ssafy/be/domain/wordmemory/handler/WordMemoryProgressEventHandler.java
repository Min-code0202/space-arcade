package com.ssafy.be.domain.wordmemory.handler;

import com.ssafy.be.domain.game.entity.type.GameType;
import com.ssafy.be.domain.wordmemory.dto.inbound.ProgressMessage;
import com.ssafy.be.domain.wordmemory.service.WordMemoryHandler;
import com.ssafy.be.global.util.JsonConverter;
import com.ssafy.be.global.websocket.dto.request.StompRequest;
import com.ssafy.be.global.websocket.handler.GameEventHandler;
import com.ssafy.be.global.websocket.publisher.type.RoomEventType;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Component;

import java.security.Principal;

/**
 * 클라가 WORD_MEMORY_PROGRESS 송신 → 점수 업데이트.
 * 200ms throttle된 메시지가 들어옴 — 별도 응답 없음 (500ms 틱 broadcaster가 발행).
 */
@Component
@RequiredArgsConstructor
public class WordMemoryProgressEventHandler implements GameEventHandler {

    private final WordMemoryHandler wordMemoryHandler;
    private final JsonConverter jsonConverter;

    @Override
    public GameType getGameType() {
        return GameType.WORD_MEMORY;
    }

    @Override
    public RoomEventType getEventType() {
        return RoomEventType.WORD_MEMORY_PROGRESS;
    }

    @Override
    public void handle(StompRequest<?> request, String roomId, Principal principal) {
        ProgressMessage payload = jsonConverter.convert(request.payload(), ProgressMessage.class);
        wordMemoryHandler.onProgress(roomId, Long.parseLong(principal.getName()), payload.score());
    }
}
