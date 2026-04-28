package com.ssafy.be.domain.bubbleboom.repository;

import com.fasterxml.jackson.core.type.TypeReference;
import com.ssafy.be.domain.bubbleboom.model.BubbleBoomSession;
import com.ssafy.be.domain.bubbleboom.util.BubbleBoomRedisKeys;
import com.ssafy.be.global.infra.redis.RedisOperator;
import com.ssafy.be.global.util.JsonConverter;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Repository;

import java.util.Map;
import java.util.Optional;
import java.util.concurrent.TimeUnit;

@RequiredArgsConstructor
@Repository
public class BubbleBoomSessionRepository {
    public static final long SESSION_EXPIRATION = 300000;
    private final RedisOperator redisOperator;
    private final JsonConverter jsonConverter;

    public void save(String roomId, BubbleBoomSession session) {
        String key = BubbleBoomRedisKeys.getSessionKey(roomId);

        redisOperator.putHashEntries(
                key,
                jsonConverter.convert(session, new TypeReference<Map<String, String>>() {})
        );

        redisOperator.setExpire(key, SESSION_EXPIRATION, TimeUnit.MILLISECONDS);
    }

    public Optional<BubbleBoomSession> findById(String roomId) {
        String key = BubbleBoomRedisKeys.getSessionKey(roomId);

        return Optional.ofNullable(redisOperator.getHashEntries(key))
                .filter(map -> !map.isEmpty())
                .map(map -> jsonConverter.convert(map, BubbleBoomSession.class));
    }

    public void delete(String roomId) {
        redisOperator.delete(BubbleBoomRedisKeys.getSessionKey(roomId));
    }
}
