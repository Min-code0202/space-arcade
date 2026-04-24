package com.ssafy.be.domain.bulletdodge.controller;

import com.ssafy.be.domain.bulletdodge.dto.request.PlayerClearRequest;
import com.ssafy.be.domain.bulletdodge.dto.request.PlayerDeathRequest;
import com.ssafy.be.domain.bulletdodge.service.BulletDodgeService;
import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.messaging.handler.annotation.DestinationVariable;
import org.springframework.messaging.handler.annotation.MessageMapping;
import org.springframework.messaging.handler.annotation.Payload;
import org.springframework.stereotype.Controller;

import java.security.Principal;

/**
 * BulletDodge WebSocket 메시지 컨트롤러.
 *
 * [엔드포인트]
 *   /app/bulletdodge/{sessionId}/death  → 사망 보고
 *   /app/bulletdodge/{sessionId}/clear  → 클리어 보고
 *
 * [인증]
 *   STOMP CONNECT 시 JWT에서 추출된 userId가 Principal.getName()으로 들어옴.
 *   Long으로 파싱.
 *
 * [에러 처리]
 *   비즈니스 로직 검증은 Service에서. 컨트롤러는 Principal 유효성과 파싱만.
 *   잘못된 메시지는 무시(log.warn) — STOMP 에러로 응답하지 않음 (게임 진행 우선).
 */
@Slf4j
@Controller
@RequiredArgsConstructor
public class BulletDodgeController {

    private final BulletDodgeService bulletDodgeService;

    @MessageMapping("/bulletdodge/{sessionId}/death")
    public void onDeath(
            @DestinationVariable String sessionId,
            @Valid @Payload PlayerDeathRequest msg,
            Principal principal
    ) {
        Long userId = extractUserId(principal, sessionId, "death");
        if (userId == null) return;
        bulletDodgeService.onDeath(sessionId, userId, msg.survivalTimeSec());
    }

    @MessageMapping("/bulletdodge/{sessionId}/clear")
    public void onClear(
            @DestinationVariable String sessionId,
            @Valid @Payload PlayerClearRequest msg,
            Principal principal
    ) {
        Long userId = extractUserId(principal, sessionId, "clear");
        if (userId == null) return;
        bulletDodgeService.onClear(sessionId, userId);
    }

    private Long extractUserId(Principal principal, String sessionId, String op) {
        if (principal == null) {
            log.warn("인증 없는 {} 메시지 session={}", op, sessionId);
            return null;
        }
        try {
            return Long.parseLong(principal.getName());
        } catch (NumberFormatException e) {
            log.warn("userId 파싱 실패 session={} principal={}", sessionId, principal.getName());
            return null;
        }
    }
}
