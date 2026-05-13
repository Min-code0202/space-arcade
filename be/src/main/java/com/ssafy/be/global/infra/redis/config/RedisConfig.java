package com.ssafy.be.global.infra.redis.config;

import com.ssafy.be.global.infra.redis.service.RedisPubSubService;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.boot.autoconfigure.data.redis.RedisProperties;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.data.redis.connection.RedisConnectionFactory;
import org.springframework.data.redis.connection.RedisPassword;
import org.springframework.data.redis.connection.RedisStandaloneConfiguration;
import org.springframework.data.redis.connection.lettuce.LettuceConnectionFactory;
import org.springframework.data.redis.connection.lettuce.LettucePoolingClientConfiguration;
import org.springframework.data.redis.core.StringRedisTemplate;
import org.springframework.data.redis.listener.ChannelTopic;
import org.springframework.data.redis.listener.PatternTopic;
import org.springframework.data.redis.listener.RedisMessageListenerContainer;
import org.springframework.data.redis.listener.adapter.MessageListenerAdapter;
import org.springframework.util.StringUtils;

import static com.ssafy.be.global.infra.redis.service.RedisPubSubService.INTERNAL_PRIVATE_CHANNEL;

@RequiredArgsConstructor
@Slf4j
@Configuration
public class RedisConfig {
    public static final String TOPIC_PATTERN = "/topic/room/*";
    private final RedisProperties redisProperties;

    @Bean
    RedisConnectionFactory redisConnectionFactory() {
        RedisStandaloneConfiguration standaloneConfig = new RedisStandaloneConfiguration(
                redisProperties.getHost(), redisProperties.getPort()
        );

        if (StringUtils.hasText(redisProperties.getPassword())) {
            standaloneConfig.setPassword(RedisPassword.of(redisProperties.getPassword()));
        }

        if (!redisProperties.getSsl().isEnabled()) {
            return new LettuceConnectionFactory(standaloneConfig);
        }

        LettucePoolingClientConfiguration clientConfig = LettucePoolingClientConfiguration.builder()
                .useSsl()
                .build();

        return new LettuceConnectionFactory(standaloneConfig, clientConfig);
    }

    @Bean
    public StringRedisTemplate stringRedisTemplate(RedisConnectionFactory factory) {
        return new StringRedisTemplate(factory);
    }


    @Bean
    public RedisMessageListenerContainer redisMessageListenerContainer(
            RedisConnectionFactory redisConnectionFactory, MessageListenerAdapter messageListenerAdapter){
        RedisMessageListenerContainer container = new RedisMessageListenerContainer();
        container.setConnectionFactory(redisConnectionFactory);
        // BROADCAST — 방 단위 broadcast 채널 패턴 매칭
        container.addMessageListener(messageListenerAdapter, new PatternTopic(TOPIC_PATTERN));
        // PRIVATE — cross-server user-destination 라우팅 전용 채널. 모든 BE가 envelope을 수신해
        // 각자 convertAndSendToUser 호출 → user session이 있는 BE에서만 실제 STOMP 송신.
        container.addMessageListener(messageListenerAdapter, new ChannelTopic(INTERNAL_PRIVATE_CHANNEL));
        return container;
    }

    @Bean
    public MessageListenerAdapter messageListenerAdapter(RedisPubSubService redisPubSubService){
        return new MessageListenerAdapter(redisPubSubService, "onMessage"); // RedisPubSubService의 onMessage가 수신된 메시지를 처리하도록 지정
    }
}