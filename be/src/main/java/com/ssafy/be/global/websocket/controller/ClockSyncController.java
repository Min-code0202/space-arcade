package com.ssafy.be.global.websocket.controller;

import com.ssafy.be.global.websocket.dto.request.ClockSyncRequest;
import com.ssafy.be.global.websocket.dto.response.ClockSyncResponse;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.messaging.handler.annotation.MessageMapping;
import org.springframework.messaging.simp.SimpMessagingTemplate;
import org.springframework.stereotype.Controller;

import java.security.Principal;

/**
 * NTP 스타일 시계 동기화 핸들러.
 *
 * FE가 PING 보내면 즉시 PONG으로 BE 시각을 회신. FE는 왕복 시간(RTT)으로 편도 latency를
 * 추정해 offset 편향을 제거한다 → 회선 차이 무관하게 모든 사용자의 getServerTime() 일치.
 *
 * [의도적으로 RoomEventDispatcher 우회]
 *   - room 컨텍스트 불필요 (boot 시점, 룸 입장 전에도 호출 가능해야 함).
 *   - SimpMessagingTemplate 직접 사용 (Redis pub/sub 우회) — Redis 경유 시 RTT에 추가 latency가
 *     섞여 측정 정확도 저하. 같은 pod 안에서 in-memory로 즉시 응답해야 NTP 의미 있음.
 *
 * Cross-pod 이슈 없음: STOMP 세션은 단일 pod에 sticky하므로 PING 받은 pod이 곧 user 세션을
 * 가진 pod임이 보장됨.
 */
@Slf4j
@RequiredArgsConstructor
@Controller
public class ClockSyncController {
    private static final String USER_DESTINATION = "/queue/clock";

    private final SimpMessagingTemplate messagingTemplate;

    @MessageMapping("/clock/ping")
    public void onPing(ClockSyncRequest request, Principal principal) {
        if (principal == null) return;
        ClockSyncResponse response = new ClockSyncResponse(
                request.clientTime(),
                System.currentTimeMillis()
        );
        messagingTemplate.convertAndSendToUser(
                principal.getName(),
                USER_DESTINATION,
                response
        );
    }
}
