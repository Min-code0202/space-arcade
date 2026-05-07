package com.ssafy.be.domain.room.handler;

import com.ssafy.be.domain.game.service.GameService;
import com.ssafy.be.global.websocket.dto.request.StompRequest;
import com.ssafy.be.global.websocket.handler.RoomEventHandler;
import com.ssafy.be.global.websocket.publisher.type.RoomEventType;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Component;

import java.security.Principal;

import static com.ssafy.be.global.websocket.publisher.type.RoomEventType.ROOM_RESYNC;

/**
 * 클라이언트 새로고침/재접속 시 현재 진행 중인 게임 상태를 PRIVATE으로 재발행해
 * 게임에 다시 참가할 수 있게 해주는 핸들러.
 *
 * 흐름:
 *   FE 소켓 connect → ROOM_RESYNC publish (payload 없음)
 *     → 이 핸들러 → GameService.resyncCurrentGame
 *       → GAME_LOAD(scheduledStartAt=past) PRIVATE 재발행
 *       → 현재 게임 핸들러의 handleResync로 게임별 START PRIVATE 재발행
 *
 * 방이 WAITING/FINISHED면 GameService에서 no-op — RoomSyncHandler(ROOM_SYNC)가
 * 방 정보 기본 동기화는 별개로 처리하므로 충돌 없음.
 */
@RequiredArgsConstructor
@Component
public class RoomResyncHandler implements RoomEventHandler {

    private final GameService gameService;

    @Override
    public RoomEventType getEventType() {
        return ROOM_RESYNC;
    }

    @Override
    public void handle(StompRequest<?> request, String roomId, Principal principal) {
        Long userId = Long.parseLong(principal.getName());
        gameService.resyncCurrentGame(roomId, userId);
    }
}
