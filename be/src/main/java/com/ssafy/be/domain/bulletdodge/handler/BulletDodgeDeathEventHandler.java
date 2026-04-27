package com.ssafy.be.domain.bulletdodge.handler;

import com.ssafy.be.domain.bulletdodge.dto.request.PlayerDeathRequest;
import com.ssafy.be.domain.bulletdodge.service.BulletDodgeHandler;
import com.ssafy.be.domain.game.entity.type.GameType;
import com.ssafy.be.global.util.JsonConverter;
import com.ssafy.be.global.websocket.dto.request.StompRequest;
import com.ssafy.be.global.websocket.handler.GameEventHandler;
import com.ssafy.be.global.websocket.publisher.type.RoomEventType;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Component;

import java.security.Principal;

/**
 * 클라가 사망 보고 (`BULLET_DODGE_DEATH`)를 보내면 BulletDodgeHandler에 위임.
 */
@Component
@RequiredArgsConstructor
public class BulletDodgeDeathEventHandler implements GameEventHandler {

    private final BulletDodgeHandler bulletDodgeHandler;
    private final JsonConverter jsonConverter;

    @Override
    public GameType getGameType() {
        return GameType.BULLET_DODGE;
    }

    @Override
    public RoomEventType getEventType() {
        return RoomEventType.BULLET_DODGE_DEATH;
    }

    @Override
    public void handle(StompRequest<?> request, String roomId, Principal principal) {
        PlayerDeathRequest payload = jsonConverter.convert(request.payload(), PlayerDeathRequest.class);
        bulletDodgeHandler.onDeath(roomId, Long.parseLong(principal.getName()), payload.survivalTimeSec());
    }
}
