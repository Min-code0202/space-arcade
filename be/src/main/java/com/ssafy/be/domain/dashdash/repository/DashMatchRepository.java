package com.ssafy.be.domain.dashdash.repository;

import com.ssafy.be.domain.dashdash.model.DashMatch;
import com.ssafy.be.domain.dashdash.util.DashRedisKeys;
import com.ssafy.be.global.infra.redis.RedisOperator;
import com.ssafy.be.global.util.JsonConverter;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Repository;

import java.time.Duration;
import java.util.Optional;

@RequiredArgsConstructor
@Repository
public class DashMatchRepository {
    private static final Duration EXPIRATION = Duration.ofDays(1);

    private final RedisOperator redisOperator;
    private final JsonConverter jsonConverter;

    public Optional<DashMatch> findByRoomId(String roomId) {
        String value = redisOperator.getValue(DashRedisKeys.getMatchKey(roomId));
        return Optional.ofNullable(value)
                .filter(v -> !v.isBlank())
                .map(v -> jsonConverter.fromJson(v, DashMatch.class));
    }

    public void save(DashMatch match) {
        redisOperator.setValue(
                DashRedisKeys.getMatchKey(match.roomId()),
                jsonConverter.toJson(match),
                EXPIRATION
        );
    }
}
