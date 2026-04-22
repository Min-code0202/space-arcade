package com.ssafy.be.domain.carrotraid.repository;

import com.ssafy.be.domain.carrotraid.model.CarrotRaidPlayer;
import com.ssafy.be.domain.carrotraid.util.CarrotRaidRedisKeys;
import com.ssafy.be.global.infra.redis.RedisOperator;
import com.ssafy.be.global.util.JsonConverter;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Repository;

import java.time.Duration;
import java.util.Comparator;
import java.util.List;
import java.util.Optional;
import java.util.Set;

@RequiredArgsConstructor
@Repository
public class CarrotRaidPlayerRepository {
    private static final Duration EXPIRATION = Duration.ofDays(1);

    private final RedisOperator redisOperator;
    private final JsonConverter jsonConverter;

    public Optional<CarrotRaidPlayer> findByRoomIdAndUserId(String roomId, Long userId) {
        String key = CarrotRaidRedisKeys.getPlayerKey(roomId, userId);
        String value = redisOperator.getValue(key);

        return Optional.ofNullable(value)
                .filter(saved -> !saved.isBlank())
                .map(saved -> jsonConverter.fromJson(saved, CarrotRaidPlayer.class));
    }

    public List<CarrotRaidPlayer> findAllByRoomId(String roomId) {
        Set<String> keys = redisOperator.getKeys(CarrotRaidRedisKeys.getPlayerKeyPattern(roomId));
        if (keys == null || keys.isEmpty()) {
            return List.of();
        }

        return keys.stream()
                .map(redisOperator::getValue)
                .filter(value -> value != null && !value.isBlank())
                .map(value -> jsonConverter.fromJson(value, CarrotRaidPlayer.class))
                .sorted(Comparator.comparing(CarrotRaidPlayer::userId))
                .toList();
    }

    public void save(String roomId, CarrotRaidPlayer player) {
        redisOperator.setValue(
                CarrotRaidRedisKeys.getPlayerKey(roomId, player.userId()),
                jsonConverter.toJson(player),
                EXPIRATION
        );
    }
}
