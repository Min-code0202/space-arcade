package com.ssafy.be.global.websocket.config;

import com.ssafy.be.global.websocket.exception.WebSocketErrorHandler;
import com.ssafy.be.global.websocket.interceptor.JwtAuthenticationInterceptor;
import com.ssafy.be.global.websocket.metrics.WebSocketMetrics;
import lombok.RequiredArgsConstructor;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.context.annotation.Configuration;
import org.springframework.messaging.simp.config.ChannelRegistration;
import org.springframework.messaging.simp.config.MessageBrokerRegistry;
import org.springframework.scheduling.concurrent.ThreadPoolTaskScheduler;
import org.springframework.web.socket.CloseStatus;
import org.springframework.web.socket.WebSocketSession;
import org.springframework.web.socket.config.annotation.EnableWebSocketMessageBroker;
import org.springframework.web.socket.config.annotation.StompEndpointRegistry;
import org.springframework.web.socket.config.annotation.WebSocketMessageBrokerConfigurer;
import org.springframework.web.socket.config.annotation.WebSocketTransportRegistration;
import org.springframework.web.socket.handler.WebSocketHandlerDecorator;

@RequiredArgsConstructor
@EnableWebSocketMessageBroker
@Configuration
public class WebSocketConfig implements WebSocketMessageBrokerConfigurer {
    @Value("${was.cors-allow-origins}")
    private String[] corsAllowOrigins;

    private final JwtAuthenticationInterceptor jwtAuthenticationInterceptor;
    private final WebSocketErrorHandler webSocketErrorHandler;
    private final WebSocketMetrics webSocketMetrics;

    /**
     * STOMP 채널 처리 thread pool 크기. 기본값(CPU * 2)이 2vCPU EC2에서 4 thread만 할당되어
     * 100명 동접 + 1Hz ranking publish 시 backpressure → DISCONNECT 처리 분 단위 지연 발생.
     * 충분한 여유로 큐 backlog가 쌓이지 않게 설정. queueCapacity 명시로 무한 큐 OOM 방어.
     */
    private static final int CHANNEL_CORE_POOL_SIZE = 16;
    private static final int CHANNEL_MAX_POOL_SIZE = 64;
    private static final int CHANNEL_QUEUE_CAPACITY = 20_000;

    /** STOMP heartbeat — 10s 간격(server↔client 양방향). dead session 감지를 OS TCP keepalive(2시간)에
     *  의존하지 않고 application layer에서 빠르게(최대 ~20s) 감지 → ghost session 메트릭/세션 누적 차단. */
    private static final long HEARTBEAT_INTERVAL_MS = 10_000L;

    @Override
    public void registerStompEndpoints(StompEndpointRegistry registry) {
        registry.addEndpoint("/ws-connect")
                .setAllowedOrigins(corsAllowOrigins);

        registry.setErrorHandler(webSocketErrorHandler);
    }

    @Override
    public void configureMessageBroker(MessageBrokerRegistry registry) {
        ThreadPoolTaskScheduler heartbeatScheduler = new ThreadPoolTaskScheduler();
        heartbeatScheduler.setPoolSize(2);
        heartbeatScheduler.setThreadNamePrefix("ws-heartbeat-");
        heartbeatScheduler.initialize();

        registry.setApplicationDestinationPrefixes("/app");
        // SimpleBroker(in-memory)로 다시 — BE 인스턴스 간 메시지 동기화는 이미 RedisPubSubService가
        // 담당(RedisConfig의 PatternTopic("/topic/room/*") subscriber). RabbitMQ relay 시도했으나
        // RabbitMQ STOMP는 destination에 `/` 사용 안 허용(`.` 만 routing-key separator)이라
        // `/topic/room/<UUID>` 형식이 invalid topic으로 거부됨.
        registry.enableSimpleBroker("/topic", "/queue")
                .setTaskScheduler(heartbeatScheduler)
                .setHeartbeatValue(new long[]{HEARTBEAT_INTERVAL_MS, HEARTBEAT_INTERVAL_MS});
        registry.setUserDestinationPrefix("/user");
    }

    @Override
    public void configureClientInboundChannel(ChannelRegistration registration) {
        registration.taskExecutor()
                .corePoolSize(CHANNEL_CORE_POOL_SIZE)
                .maxPoolSize(CHANNEL_MAX_POOL_SIZE)
                .queueCapacity(CHANNEL_QUEUE_CAPACITY);
        registration.interceptors(jwtAuthenticationInterceptor);
    }

    @Override
    public void configureClientOutboundChannel(ChannelRegistration registration) {
        registration.taskExecutor()
                .corePoolSize(CHANNEL_CORE_POOL_SIZE)
                .maxPoolSize(CHANNEL_MAX_POOL_SIZE)
                .queueCapacity(CHANNEL_QUEUE_CAPACITY);
    }

    /**
     * Transport(NIO) layer lifecycle hook — STOMP inbound channel 백프레셔와 무관하게 즉시 호출됨.
     *
     * 이전엔 SessionConnectedEvent/SessionDisconnectEvent로 카운터 갱신했는데, 이 이벤트들은
     * STOMP clientInboundChannel에서 처리되어 inbound 큐가 backlog면 카운터 +/- 가 분 단위 지연됨.
     * Tomcat WebSocket layer의 afterConnectionEstablished/Closed는 NIO thread에서 직접 호출되어
     * STOMP 채널과 디커플 → 카운터가 실시간 정확.
     *
     * 의미 변화: 카운터가 "STOMP 인증된 세션"에서 "TCP/WS 핸드셰이크 완료 연결"로 바뀜.
     * 인증 실패한 짧은 connection도 잠깐 +1 카운트되지만 인증 실패는 즉시 close되어 -1 → 영향 미미.
     */
    @Override
    public void configureWebSocketTransport(WebSocketTransportRegistration registration) {
        registration.addDecoratorFactory(handler -> new WebSocketHandlerDecorator(handler) {
            @Override
            public void afterConnectionEstablished(WebSocketSession session) throws Exception {
                webSocketMetrics.onTransportConnect();
                super.afterConnectionEstablished(session);
            }

            @Override
            public void afterConnectionClosed(WebSocketSession session, CloseStatus status) throws Exception {
                webSocketMetrics.onTransportDisconnect();
                super.afterConnectionClosed(session, status);
            }
        });
    }
}
