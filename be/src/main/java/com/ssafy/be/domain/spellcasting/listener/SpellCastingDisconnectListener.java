package com.ssafy.be.domain.spellcasting.listener;

import com.ssafy.be.domain.spellcasting.service.SpellCastingHandler;
import lombok.RequiredArgsConstructor;
import org.springframework.context.event.EventListener;
import org.springframework.stereotype.Component;
import org.springframework.web.socket.messaging.SessionDisconnectEvent;

/**
 * 마지막 게임이 SPELL_CASTING일 때 사용자 disconnect 시 timeout(70s) 대기 없이 즉시 GAME_END 발화.
 */
@RequiredArgsConstructor
@Component
public class SpellCastingDisconnectListener {
    private final SpellCastingHandler spellCastingHandler;

    @EventListener
    public void handleDisconnect(SessionDisconnectEvent event) {
        spellCastingHandler.handleDisconnect(event.getSessionId());
    }
}
