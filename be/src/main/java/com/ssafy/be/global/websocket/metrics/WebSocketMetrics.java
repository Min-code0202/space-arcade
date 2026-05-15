package com.ssafy.be.global.websocket.metrics;

import io.micrometer.core.instrument.Gauge;
import io.micrometer.core.instrument.MeterRegistry;
import jakarta.annotation.PostConstruct;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.stereotype.Component;

import java.util.concurrent.atomic.AtomicInteger;

/**
 * WebSocket 활성 연결 수 Prometheus 메트릭.
 *
 * [지표]
 *   websocket_connections_active — TCP/WebSocket 핸드셰이크 완료 기준의 활성 연결 수.
 *
 * [측정 위치 — Transport layer (NIO)]
 *   WebSocketConfig.configureWebSocketTransport의 WebSocketHandlerDecorator가
 *   afterConnectionEstablished/Closed에서 onTransportConnect/Disconnect 호출.
 *   STOMP clientInboundChannel과 무관하게 NIO thread에서 즉시 실행되므로 백프레셔로 인한
 *   카운터 lag 없음.
 *
 * [이전 구현 (제거됨)]
 *   SessionConnectedEvent/SessionDisconnectEvent로 갱신했지만, 이 이벤트들은 STOMP
 *   inbound channel을 거쳐 처리되어 큐 backlog 시 분 단위 지연 → ghost session 카운트 누적.
 *
 * [의미상 한계 — 메트릭 자체로는 동시 사용자 수 ≠ 활성 연결 수]
 *   - 멀티탭: 동일 사용자가 탭 N개 = 카운트 N
 *   - pod별 in-memory: 멀티 pod 환경에선 cluster-wide sum이 cross-pod ghost로 일시 inflate 가능
 *   - 인증 실패 짧은 connection도 잠깐 +1 (close 직후 -1)
 *   "고유 사용자 수"가 아닌 "활성 transport 연결 수"임을 Grafana 패널 제목에 명시할 것.
 *
 * [Grafana 쿼리 예시]
 *   websocket_connections_active{instance="ec2-front"}    # EC2 인스턴스별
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
                .description("Active WebSocket transport connections (TCP/WS handshake 완료 기준 — STOMP 인증/멀티탭 무관)")
                .register(registry);
    }

    /**
     * Transport 핸드셰이크 완료 시 호출. WebSocketHandlerDecorator가 NIO thread에서 직접 호출.
     */
    public void onTransportConnect() {
        int now = activeConnections.incrementAndGet();
        log.debug("WS transport connect — active={}", now);
    }

    /**
     * Transport close 시 호출. socket close 즉시 실행되어 ghost session 메트릭 잔류 시간 최소화.
     */
    public void onTransportDisconnect() {
        int now = activeConnections.decrementAndGet();
        if (now < 0) {
            // 이론상 disconnect가 connect보다 먼저 올 일은 없지만, decorator 등록 전 핸드셰이크된
            // 세션이 disconnect만 호출되거나 재시작 직후 ghost 정리 등에서 음수로 빠질 수 있어 0 클램프.
            activeConnections.set(0);
            log.warn("WS transport disconnect — counter underflow, reset to 0");
        } else {
            log.debug("WS transport disconnect — active={}", now);
        }
    }
}
