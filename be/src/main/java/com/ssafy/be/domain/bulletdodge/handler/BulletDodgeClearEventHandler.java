package com.ssafy.be.domain.bulletdodge.handler;

import com.ssafy.be.domain.bulletdodge.service.BulletDodgeHandler;
import com.ssafy.be.domain.game.entity.type.GameType;
import com.ssafy.be.global.websocket.dto.request.StompRequest;
import com.ssafy.be.global.websocket.handler.GameEventHandler;
import com.ssafy.be.global.websocket.publisher.type.RoomEventType;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Component;

import java.security.Principal;

/**
 * 클라가 클리어 보고 (`BULLET_DODGE_CLEAR`)를 보내면 BulletDodgeHandler에 위임.
 * 페이로드 비어있음 — 서버가 60초로 고정 처리.
 */
@Component
@RequiredArgsConstructor
public class BulletDodgeClearEventHandler implements GameEventHandler {

    private final BulletDodgeHandler bulletDodgeHandler;

    @Override
    public GameType getGameType() {
        return GameType.BULLET_DODGE;
    }

    @Override
    public RoomEventType getEventType() {
        return RoomEventType.BULLET_DODGE_CLEAR;
    }

    @Override
    public void handle(StompRequest<?> request, String roomId, Principal principal) {
        bulletDodgeHandler.onClear(roomId, Long.parseLong(principal.getName()));
    }
}
