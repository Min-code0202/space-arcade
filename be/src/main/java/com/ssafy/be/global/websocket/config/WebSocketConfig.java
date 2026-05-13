package com.ssafy.be.global.websocket.config;

import com.ssafy.be.global.websocket.exception.WebSocketErrorHandler;
import com.ssafy.be.global.websocket.interceptor.JwtAuthenticationInterceptor;
import lombok.RequiredArgsConstructor;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.context.annotation.Configuration;
import org.springframework.messaging.simp.config.ChannelRegistration;
import org.springframework.messaging.simp.config.MessageBrokerRegistry;
import org.springframework.web.socket.config.annotation.EnableWebSocketMessageBroker;
import org.springframework.web.socket.config.annotation.StompEndpointRegistry;
import org.springframework.web.socket.config.annotation.WebSocketMessageBrokerConfigurer;

@RequiredArgsConstructor
@EnableWebSocketMessageBroker
@Configuration
public class WebSocketConfig implements WebSocketMessageBrokerConfigurer {
    @Value("${was.cors-allow-origins}")
    private String[] corsAllowOrigins;

    private final JwtAuthenticationInterceptor jwtAuthenticationInterceptor;
    private final WebSocketErrorHandler webSocketErrorHandler;

    @Override
    public void registerStompEndpoints(StompEndpointRegistry registry) {
        registry.addEndpoint("/ws-connect")
                .setAllowedOrigins(corsAllowOrigins);

        registry.setErrorHandler(webSocketErrorHandler);
    }

    @Override
    public void configureMessageBroker(MessageBrokerRegistry registry) {
        registry.setApplicationDestinationPrefixes("/app");
        // SimpleBroker(in-memory)로 다시 — BE 인스턴스 간 메시지 동기화는 이미 RedisPubSubService가
        // 담당(RedisConfig의 PatternTopic("/topic/room/*") subscriber). RabbitMQ relay 시도했으나
        // RabbitMQ STOMP는 destination에 `/` 사용 안 허용(`.` 만 routing-key separator)이라
        // `/topic/room/<UUID>` 형식이 invalid topic으로 거부됨.
        registry.enableSimpleBroker("/topic", "/queue");
        registry.setUserDestinationPrefix("/user");
    }

    @Override
    public void configureClientInboundChannel(ChannelRegistration registration) {
        registration.interceptors(jwtAuthenticationInterceptor);
    }
}
