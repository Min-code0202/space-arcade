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
 * 클라가 BULLET_DODGE_READY를 보내면 BulletDodgeHandler.handleReady()로 위임.
 *
 * [목적]
 *   GAME_LOAD 후 fe Shell의 between-games 5초 + BE start() 3초 사이 타이밍 차로
 *   start()의 BROADCAST BULLET_DODGE_START가 fe App 마운트 전에 발화되어 누락되는 문제 회피.
 *   각 클라가 마운트 후 READY 송신 → BE가 PRIVATE으로 START 재발행해 보장.
 *   (DASH_DASH의 DASH_DASH_READY 패턴과 동일)
 */
@Component
@RequiredArgsConstructor
public class BulletDodgeReadyEventHandler implements GameEventHandler {

    private final BulletDodgeHandler bulletDodgeHandler;

    @Override
    public GameType getGameType() {
        return GameType.BULLET_DODGE;
    }

    @Override
    public RoomEventType getEventType() {
        return RoomEventType.BULLET_DODGE_READY;
    }

    @Override
    public void handle(StompRequest<?> request, String roomId, Principal principal) {
        bulletDodgeHandler.handleReady(roomId, Long.parseLong(principal.getName()));
    }
}
