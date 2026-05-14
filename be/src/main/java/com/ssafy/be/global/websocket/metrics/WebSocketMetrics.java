package com.ssafy.be.global.websocket.metrics;

import io.micrometer.core.instrument.Gauge;
import io.micrometer.core.instrument.MeterRegistry;
import jakarta.annotation.PostConstruct;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.context.event.EventListener;
import org.springframework.stereotype.Component;
import org.springframework.web.socket.messaging.SessionConnectedEvent;
import org.springframework.web.socket.messaging.SessionDisconnectEvent;

import java.util.concurrent.atomic.AtomicInteger;

/**
 * WebSocket(STOMP) 활성 세션 수 Prometheus 메트릭.
 *
 * [지표]
 *   websocket_connections_active — 현재 연결된 STOMP 세션 수 (= 실시간 동접 플레이어 수)
 *
 * [후킹 방식]
 *   raw TextWebSocketHandler가 아니라 STOMP라서 Spring의 ApplicationEvent로 받음:
 *     - SessionConnectedEvent: STOMP CONNECT frame 인증 완료 후 1회 발생
 *     - SessionDisconnectEvent: STOMP DISCONNECT 또는 소켓 drop 시 1회 발생
 *   (SessionConnectEvent는 frame 도착 시점이라 인증 실패 케이스도 카운트 — 동접자 지표엔
 *    부적합. SessionConnectedEvent가 맞음.)
 *
 * [멀티 탭]
 *   동일 사용자가 탭 2개 열면 STOMP 세션 2개 → 메트릭 2 증가. "고유 사용자 수"가 아니라
 *   "활성 연결 수"임을 Grafana 패널 제목에 명시할 것.
 *
 * [Grafana 쿼리 예시]
 *   websocket_connections_active{instance="ec2-front"}    # EC2 인스턴스만
 *   sum(websocket_connections_active)                      # 전체 합산
 */
@Slf4j
@Component
@RequiredArgsConstructor
public class WebSocketMetrics {

    private final MeterRegistry registry;

    private final AtomicInteger activeConnections = new AtomicInteger(0);

    @PostConstruct
    void registerGauge() {
        Gauge.builder("websocket.connections.active", activeConnections, AtomicInteger::get)
                .description("Active WebSocket(STOMP) connections — 실시간 동접 플레이어 수")
                .register(registry);
    }

    @EventListener
    public void onConnected(SessionConnectedEvent event) {
        int now = activeConnections.incrementAndGet();
        // 튕김 추적 — debug → info로 격상. user/session 정보도 같이.
        String user = event.getUser() != null ? event.getUser().getName() : "(no-auth)";
        log.info("WS connect — active={} user={} session={}", now, user, event.getMessage().getHeaders());
    }

    @EventListener
    public void onDisconnect(SessionDisconnectEvent event) {
        int now = activeConnections.decrementAndGet();
        // 튕김 추적 — closeStatus 코드/이유로 정상 종료(1000) vs abnormal(1006/1011 등) 구분.
        // SessionDisconnectEvent.getCloseStatus()는 nullable. STOMP DISCONNECT frame은 null,
        // socket drop은 code(예: 1006 abnormal closure)가 있음.
        String user = event.getUser() != null ? event.getUser().getName() : "(no-auth)";
        String sessionId = event.getSessionId();
        String closeStatus = event.getCloseStatus() != null ? event.getCloseStatus().toString() : "STOMP DISCONNECT";
        if (now < 0) {
            activeConnections.set(0);
            log.warn("WS disconnect — counter underflow, reset to 0. user={} session={} close={}",
                    user, sessionId, closeStatus);
        } else {
            log.info("WS disconnect — active={} user={} session={} close={}",
                    now, user, sessionId, closeStatus);
        }
    }
}
