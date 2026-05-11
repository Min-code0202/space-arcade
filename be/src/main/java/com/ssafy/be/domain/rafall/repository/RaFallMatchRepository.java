package com.ssafy.be.domain.rafall.repository;

import com.ssafy.be.domain.rafall.model.RaFallMatch;
import com.ssafy.be.domain.rafall.util.RaFallRedisKeys;
import com.ssafy.be.global.infra.redis.RedisOperator;
import com.ssafy.be.global.util.JsonConverter;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Repository;

import java.time.Duration;
import java.util.Optional;

@RequiredArgsConstructor
@Repository
public class RaFallMatchRepository {
    private static final Duration EXPIRATION = Duration.ofDays(1);

    private final RedisOperator redisOperator;
    private final JsonConverter jsonConverter;

    public Optional<RaFallMatch> findByRoomId(String roomId) {
        String value = redisOperator.getValue(RaFallRedisKeys.getMatchKey(roomId));
        return Optional.ofNullable(value)
                .filter(saved -> !saved.isBlank())
                .map(saved -> jsonConverter.fromJson(saved, RaFallMatch.class));
    }

    public void save(RaFallMatch match) {
        redisOperator.setValue(
                RaFallRedisKeys.getMatchKey(match.roomId()),
                jsonConverter.toJson(match),
                EXPIRATION
        );
    }
}
