package com.ssafy.be.domain.froghop.handler;

import com.ssafy.be.domain.game.entity.type.GameType;
import com.ssafy.be.global.websocket.dto.request.StompRequest;
import com.ssafy.be.global.websocket.handler.GameEventHandler;
import com.ssafy.be.global.websocket.publisher.type.RoomEventType;
import lombok.extern.slf4j.Slf4j;
import org.springframework.stereotype.Component;

import java.security.Principal;

/**
 * FE 호환용 no-op 핸들러.
 *
 * BE는 READY wait 패턴을 폐기하고 즉시 FROG_HOP_START broadcast 방식으로 전환했지만,
 * FE 구버전 클라이언트가 여전히 FROG_HOP_READY를 송신할 수 있다.
 * 그 메시지가 RoomEventDispatcher의 handlerMap.get에서 null이 되면
 * INVALID_ROOM_EVENT_TYPE 에러가 WebSocketExceptionHandler를 통해 사용자에게 토스트로 노출된다.
 * 이를 방지하기 위해 이 핸들러는 메시지를 받아 조용히 무시한다.
 */
@Slf4j
@Component
public class FrogHopReadyHandler implements GameEventHandler {

    @Override
    public RoomEventType getEventType() {
        return RoomEventType.FROG_HOP_READY;
    }

    @Override
    public GameType getGameType() {
        return GameType.FROG_HOP;
    }

    @Override
    public void handle(StompRequest<?> request, String roomId, Principal principal) {
        // no-op — silent drop
        log.debug("FROG_HOP_READY received (no-op). roomId={}", roomId);
    }
}
