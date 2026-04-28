package com.ssafy.be.domain.mirrortyping.repository;

import com.fasterxml.jackson.core.type.TypeReference;
import com.ssafy.be.domain.mirrortyping.model.MirrorTypingSession;
import com.ssafy.be.domain.mirrortyping.util.MirrorTypingRedisKeys;
import com.ssafy.be.global.infra.redis.RedisOperator;
import com.ssafy.be.global.util.JsonConverter;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Repository;

import java.util.Map;
import java.util.Optional;
import java.util.concurrent.TimeUnit;

@RequiredArgsConstructor
@Repository
public class MirrorTypingSessionRepository {
    public static final long SESSION_EXPIRATION = 300000;
    private final RedisOperator redisOperator;
    private final JsonConverter jsonConverter;

    public void save(String roomId, MirrorTypingSession session) {
        String key = MirrorTypingRedisKeys.getSessionKey(roomId);

        redisOperator.putHashEntries(
                key,
                jsonConverter.convert(session, new TypeReference<Map<String, String>>() {})
        );

        redisOperator.setExpire(key, SESSION_EXPIRATION, TimeUnit.MILLISECONDS);
    }

    public Optional<MirrorTypingSession> findById(String roomId) {
        String key = MirrorTypingRedisKeys.getSessionKey(roomId);

        return Optional.ofNullable(redisOperator.getHashEntries(key))
                .filter(map -> !map.isEmpty())
                .map(map -> jsonConverter.convert(map, MirrorTypingSession.class));
    }

    public void delete(String roomId) {
        redisOperator.delete(MirrorTypingRedisKeys.getSessionKey(roomId));
    }
}
