package com.ssafy.be.domain.spellcasting.handler;

import com.ssafy.be.domain.game.entity.type.GameType;
import com.ssafy.be.domain.spellcasting.service.SpellCastingHandler;
import com.ssafy.be.global.websocket.dto.request.StompRequest;
import com.ssafy.be.global.websocket.handler.GameEventHandler;
import com.ssafy.be.global.websocket.publisher.type.RoomEventType;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Component;

import java.security.Principal;

/**
 * 클라가 SPELL_CASTING_JOIN 송신 → SpellCastingHandler.onJoin 위임.
 * 페이로드 없음 (서버가 GuestRepository로 닉네임 조회).
 */
@Component
@RequiredArgsConstructor
public class SpellCastingJoinEventHandler implements GameEventHandler {

    private final SpellCastingHandler swordTrainingHandler;

    @Override
    public GameType getGameType() {
        return GameType.SPELL_CASTING;
    }

    @Override
    public RoomEventType getEventType() {
        return RoomEventType.SPELL_CASTING_JOIN;
    }

    @Override
    public void handle(StompRequest<?> request, String roomId, Principal principal) {
        swordTrainingHandler.onJoin(roomId, Long.parseLong(principal.getName()));
    }
}
