package com.ssafy.be.global.infra.redis.service;

import com.ssafy.be.global.util.JsonConverter;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.data.redis.connection.Message;
import org.springframework.data.redis.connection.MessageListener;
import org.springframework.data.redis.core.StringRedisTemplate;
import org.springframework.messaging.simp.SimpMessageSendingOperations;
import org.springframework.stereotype.Service;

@Slf4j
@RequiredArgsConstructor
@Service
public class RedisPubSubService implements MessageListener {
    private final StringRedisTemplate stringRedisTemplate;
    private final SimpMessageSendingOperations messageTemplate;
    private final JsonConverter jsonConverter;

    public void publish(String channel, Object payload) { // 서버 -> 레디스
        String json = jsonConverter.toJson(payload);
        stringRedisTemplate.convertAndSend(channel, json);
    }

    @Override
    public void onMessage(Message message, byte[] pattern) { // 서버 -> 클라이언트
        String payload = new String(message.getBody());
        String channel = new String(message.getChannel());

        messageTemplate.convertAndSend(channel, payload);
    }
}