package com.ssafy.be.global.infra.redis.dto;

/**
 * Cross-server PRIVATE 라우팅용 envelope.
 *
 * BROADCAST는 Redis pub/sub로 모든 BE에 전파되지만, SimpMessagingTemplate.convertAndSendToUser는
 * 호출이 일어난 BE에 connected된 클라이언트에게만 전달됨 → 로드밸런싱 환경에서 user가 다른 BE에
 * 붙어 있으면 PRIVATE 메시지 유실. 인프라 한 곳(RedisPubSubService)에서 PRIVATE 호출을 Redis
 * pub/sub로 fan-out시켜 모든 BE에서 동일하게 convertAndSendToUser를 호출하게 만들면, user
 * session이 있는 BE만 실제로 전달하고 나머지는 no-op이 되어 cross-server 라우팅이 보장된다.
 *
 * - userId: 대상 사용자 ID (Spring user-destination resolver가 sessionId로 변환)
 * - destination: STOMP destination ("/queue/private" 등). user-destination prefix 이후 path.
 * - payloadJson: 미리 직렬화된 JSON 문자열 — 메시지 본문 그대로 클라이언트에 전달.
 */
public record PrivateRedisEnvelope(
        String userId,
        String destination,
        String payloadJson
) {}
