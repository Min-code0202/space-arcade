package com.ssafy.be.domain.wordmemory.handler;

import com.ssafy.be.domain.game.entity.type.GameType;
import com.ssafy.be.domain.wordmemory.dto.inbound.FinalSubmitMessage;
import com.ssafy.be.domain.wordmemory.service.WordMemoryHandler;
import com.ssafy.be.global.util.JsonConverter;
import com.ssafy.be.global.websocket.dto.request.StompRequest;
import com.ssafy.be.global.websocket.handler.GameEventHandler;
import com.ssafy.be.global.websocket.publisher.type.RoomEventType;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Component;

import java.security.Principal;

/**
 * 클라가 WORD_MEMORY_SUBMIT 송신 → 검증 후 최종 점수 확정.
 * 서버가 (할당 단어 ∩ 클라 제출) 교집합으로 진짜 점수 재계산 (치트 방지).
 */
@Component
@RequiredArgsConstructor
public class WordMemorySubmitEventHandler implements GameEventHandler {

    private final WordMemoryHandler wordMemoryHandler;
    private final JsonConverter jsonConverter;

    @Override
    public GameType getGameType() {
        return GameType.WORD_MEMORY;
    }

    @Override
    public RoomEventType getEventType() {
        return RoomEventType.WORD_MEMORY_SUBMIT;
    }

    @Override
    public void handle(StompRequest<?> request, String roomId, Principal principal) {
        FinalSubmitMessage payload = jsonConverter.convert(request.payload(), FinalSubmitMessage.class);
        wordMemoryHandler.onSubmit(roomId, Long.parseLong(principal.getName()), payload);
    }
}
