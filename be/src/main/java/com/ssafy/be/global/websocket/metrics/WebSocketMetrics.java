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
        log.debug("WS connect — active={}", now);
    }

    @EventListener
    public void onDisconnect(SessionDisconnectEvent event) {
        int now = activeConnections.decrementAndGet();
        if (now < 0) {
            // 이론상 disconnect가 connect보다 먼저 올 일은 없지만, 재시작 직후 ghost 세션 정리
            // 등에서 음수로 빠질 수 있어 0으로 클램프.
            activeConnections.set(0);
            log.warn("WS disconnect — counter underflow, reset to 0");
        } else {
            log.debug("WS disconnect — active={}", now);
        }
    }
}
