package com.ssafy.be.domain.carrotraid.repository;

import com.ssafy.be.domain.carrotraid.model.CarrotRaidMatch;
import com.ssafy.be.domain.carrotraid.util.CarrotRaidRedisKeys;
import com.ssafy.be.global.infra.redis.RedisOperator;
import com.ssafy.be.global.util.JsonConverter;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Repository;

import java.time.Duration;
import java.util.Optional;

@RequiredArgsConstructor
@Repository
public class CarrotRaidMatchRepository {
    private static final Duration EXPIRATION = Duration.ofDays(1);

    private final RedisOperator redisOperator;
    private final JsonConverter jsonConverter;

    public Optional<CarrotRaidMatch> findByRoomId(String roomId) {
        String key = CarrotRaidRedisKeys.getMatchKey(roomId);
        String value = redisOperator.getValue(key);

        return Optional.ofNullable(value)
                .filter(saved -> !saved.isBlank())
                .map(saved -> jsonConverter.fromJson(saved, CarrotRaidMatch.class));
    }

    public void save(CarrotRaidMatch match) {
        redisOperator.setValue(
                CarrotRaidRedisKeys.getMatchKey(match.roomId()),
                jsonConverter.toJson(match),
                EXPIRATION
        );
    }
}
