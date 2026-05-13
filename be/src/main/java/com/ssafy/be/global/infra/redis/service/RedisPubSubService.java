package com.ssafy.be.global.infra.redis.service;

import com.ssafy.be.global.infra.redis.dto.PrivateRedisEnvelope;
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

    /**
     * Cross-server PRIVATE 라우팅 전용 Redis 채널. RoomPublisher.sendToUser가 직접 호출하던
     * SimpMessagingTemplate.convertAndSendToUser는 호출 BE의 클라이언트에게만 전달되어
     * 로드밸런싱 환경에서 user가 다른 BE에 있으면 메시지 유실됨. publishPrivate가 envelope을
     * 이 채널에 broadcast하면 모든 BE의 onMessage가 받아 각자 convertAndSendToUser 호출 →
     * user session이 있는 BE만 실제 STOMP 송신, 나머지는 destination resolve 실패로 no-op.
     */
    public static final String INTERNAL_PRIVATE_CHANNEL = "/internal/private";

    private final StringRedisTemplate stringRedisTemplate;
    private final SimpMessageSendingOperations messageTemplate;
    private final JsonConverter jsonConverter;

    /**
     * BROADCAST용 publish — channel은 보통 "/topic/room/{roomId}" 형태.
     * 모든 BE가 PatternTopic("/topic/room/*")로 구독해 같은 destination으로 STOMP 송신.
     */
    public void publish(String channel, Object payload) {
        String json = jsonConverter.toJson(payload);
        stringRedisTemplate.convertAndSend(channel, json);
    }

    /**
     * PRIVATE용 publish — envelope 포장 후 /internal/private 채널에 발행.
     * 모든 BE가 받지만 userId session이 있는 BE만 실제 클라이언트에 전달.
     *
     * @param userId       대상 사용자 ID
     * @param destination  user-destination prefix 이후 STOMP destination (예: "/queue/private")
     * @param payload      메시지 본문 (직렬화 가능한 객체)
     */
    public void publishPrivate(String userId, String destination, Object payload) {
        String payloadJson = jsonConverter.toJson(payload);
        PrivateRedisEnvelope envelope = new PrivateRedisEnvelope(userId, destination, payloadJson);
        String envelopeJson = jsonConverter.toJson(envelope);
        stringRedisTemplate.convertAndSend(INTERNAL_PRIVATE_CHANNEL, envelopeJson);
    }

    @Override
    public void onMessage(Message message, byte[] pattern) {
        String channel = new String(message.getChannel());
        String body = new String(message.getBody());

        if (INTERNAL_PRIVATE_CHANNEL.equals(channel)) {
            // PRIVATE — envelope unwrap 후 user-destination 송신.
            // user session이 이 BE에 없으면 Spring이 destination resolve 실패로 메시지 drop (다른 BE가 처리).
            try {
                PrivateRedisEnvelope env = jsonConverter.fromJson(body, PrivateRedisEnvelope.class);
                messageTemplate.convertAndSendToUser(env.userId(), env.destination(), env.payloadJson());
            } catch (Exception e) {
                log.warn("PRIVATE envelope deserialization failed: {}", e.getMessage());
            }
            return;
        }

        // BROADCAST — 기존 동작 유지. channel을 그대로 STOMP destination으로 사용.
        messageTemplate.convertAndSend(channel, body);
    }
}
