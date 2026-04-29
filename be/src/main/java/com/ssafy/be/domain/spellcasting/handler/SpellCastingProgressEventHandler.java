package com.ssafy.be.domain.spellcasting.handler;

import com.ssafy.be.domain.game.entity.type.GameType;
import com.ssafy.be.domain.spellcasting.dto.inbound.ProgressMessage;
import com.ssafy.be.domain.spellcasting.service.SpellCastingHandler;
import com.ssafy.be.global.util.JsonConverter;
import com.ssafy.be.global.websocket.dto.request.StompRequest;
import com.ssafy.be.global.websocket.handler.GameEventHandler;
import com.ssafy.be.global.websocket.publisher.type.RoomEventType;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Component;

import java.security.Principal;

/**
 * 클라가 SPELL_CASTING_PROGRESS 송신 → 점수 업데이트.
 * throttle된 누적값이 들어옴 — 별도 응답 없음 (500ms 틱 broadcaster가 발행).
 */
@Component
@RequiredArgsConstructor
public class SpellCastingProgressEventHandler implements GameEventHandler {

    private final SpellCastingHandler swordTrainingHandler;
    private final JsonConverter jsonConverter;

    @Override
    public GameType getGameType() {
        return GameType.SPELL_CASTING;
    }

    @Override
    public RoomEventType getEventType() {
        return RoomEventType.SPELL_CASTING_PROGRESS;
    }

    @Override
    public void handle(StompRequest<?> request, String roomId, Principal principal) {
        ProgressMessage payload = jsonConverter.convert(request.payload(), ProgressMessage.class);
        swordTrainingHandler.onProgress(roomId, Long.parseLong(principal.getName()), payload.score());
    }
}
