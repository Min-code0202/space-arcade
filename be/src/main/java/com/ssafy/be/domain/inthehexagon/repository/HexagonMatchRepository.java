package com.ssafy.be.domain.inthehexagon.repository;

import com.ssafy.be.domain.inthehexagon.model.HexagonMatch;
import com.ssafy.be.domain.inthehexagon.util.HexagonRedisKeys;
import com.ssafy.be.global.infra.redis.RedisOperator;
import com.ssafy.be.global.util.JsonConverter;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Repository;

import java.time.Duration;
import java.util.Optional;

@RequiredArgsConstructor
@Repository
public class HexagonMatchRepository {
    private static final Duration EXPIRATION = Duration.ofDays(1);

    private final RedisOperator redisOperator;
    private final JsonConverter jsonConverter;

    public Optional<HexagonMatch> findByRoomId(String roomId) {
        String value = redisOperator.getValue(HexagonRedisKeys.getMatchKey(roomId));
        return Optional.ofNullable(value)
                .filter(v -> !v.isBlank())
                .map(v -> jsonConverter.fromJson(v, HexagonMatch.class));
    }

    public void save(HexagonMatch match) {
        redisOperator.setValue(
                HexagonRedisKeys.getMatchKey(match.roomId()),
                jsonConverter.toJson(match),
                EXPIRATION
        );
    }
}
