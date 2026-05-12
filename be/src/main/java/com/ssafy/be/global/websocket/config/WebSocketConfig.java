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

    /**
     * STOMP relay broker (RabbitMQ) 접속 정보. 두 BE 인스턴스(EC2/C5a)가 같은 broker를
     * 공유해 broadcast 메시지를 전역 전파. 이전엔 enableSimpleBroker(in-memory)라서 BE 내부
     * 클라이언트끼리만 broadcast됐고, 로드밸런싱 환경에서 같은 방 사용자가 EC2/C5a로 갈리면
     * 게임이 둘로 쪼개졌던 버그의 근본 원인.
     */
    @Value("${broker.host:rabbitmq}")
    private String brokerHost;
    @Value("${broker.port:61613}")
    private int brokerPort;
    @Value("${broker.user:guest}")
    private String brokerUser;
    @Value("${broker.pass:guest}")
    private String brokerPass;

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
        // SimpleBroker(in-memory) → RabbitMQ relay. clientLogin은 클라가 CONNECT frame에 실어보내는
        // 자격, systemLogin은 Spring 서버 자체가 broker에 보낼 때 쓰는 자격(보통 동일).
        registry.enableStompBrokerRelay("/topic", "/queue")
                .setRelayHost(brokerHost)
                .setRelayPort(brokerPort)
                .setClientLogin(brokerUser)
                .setClientPasscode(brokerPass)
                .setSystemLogin(brokerUser)
                .setSystemPasscode(brokerPass);
        registry.setUserDestinationPrefix("/user");
    }

    @Override
    public void configureClientInboundChannel(ChannelRegistration registration) {
        registration.interceptors(jwtAuthenticationInterceptor);
    }
}
