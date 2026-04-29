package com.ssafy.be.domain.mztyping.repository;

import com.fasterxml.jackson.core.type.TypeReference;
import com.ssafy.be.domain.mztyping.model.Round;
import com.ssafy.be.domain.mztyping.util.MZTypingRedisKeys;
import com.ssafy.be.global.infra.redis.RedisOperator;
import com.ssafy.be.global.util.JsonConverter;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Repository;

import java.util.Map;
import java.util.Optional;
import java.util.concurrent.TimeUnit;

@RequiredArgsConstructor
@Repository
public class MZTypingRoundRepository {
    public static final long ROUND_EXPIRATION = 20000;
    private final RedisOperator redisOperator;
    private final JsonConverter jsonConverter;

    public void save(String roomId, Round round) {
        String key = MZTypingRedisKeys.getRoundKey(roomId);

        redisOperator.putHashEntries(
                key,
                jsonConverter.convert(round, new TypeReference<Map<String, String>>() {})
        );

        redisOperator.setExpire(
                key,
                ROUND_EXPIRATION,
                TimeUnit.MILLISECONDS
        );
    }

    public Optional<Round> findById(String roomId) {
        String key = MZTypingRedisKeys.getRoundKey(roomId);

        return Optional.ofNullable(redisOperator.getHashEntries(key))
                .filter(map -> !map.isEmpty())
                .map(map -> jsonConverter.convert(map, Round.class));
    }

    public void delete(String roomId) {
        String key = MZTypingRedisKeys.getRoundKey(roomId);

        redisOperator.delete(key);
    }
}



