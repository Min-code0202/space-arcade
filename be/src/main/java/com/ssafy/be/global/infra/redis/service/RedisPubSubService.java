package com.ssafy.be.global.infra.redis.service;

import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.data.redis.connection.Message;
import org.springframework.data.redis.connection.MessageListener;
import org.springframework.data.redis.core.RedisTemplate;
import org.springframework.messaging.simp.SimpMessageSendingOperations;
import org.springframework.stereotype.Service;

@Slf4j
@RequiredArgsConstructor
@Service
public class RedisPubSubService implements MessageListener {
    public static final String TOPIC_PATTERN = "/room/*";

    private final RedisTemplate redisTemplate;
    private final SimpMessageSendingOperations messageTemplate;

    public void publish(String channel, Object payload){ // 서버 -> redis
        redisTemplate.convertAndSend(channel, payload);
    }

    @Override
    public void onMessage(Message message, byte[] pattern) { // 서버 -> 클라이언트
        String payload = new String(message.getBody());
        messageTemplate.convertAndSend(TOPIC_PATTERN, payload);
    }
}
