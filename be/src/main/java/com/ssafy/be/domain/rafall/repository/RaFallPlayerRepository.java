package com.ssafy.be.domain.rafall.repository;

import com.ssafy.be.domain.rafall.model.RaFallPlayer;
import com.ssafy.be.domain.rafall.util.RaFallRedisKeys;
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
public class RaFallPlayerRepository {
    private static final Duration EXPIRATION = Duration.ofDays(1);

    private final RedisOperator redisOperator;
    private final JsonConverter jsonConverter;

    public Optional<RaFallPlayer> findByRoomIdAndUserId(String roomId, Long userId) {
        String value = redisOperator.getValue(RaFallRedisKeys.getPlayerKey(roomId, userId));
        return Optional.ofNullable(value)
                .filter(saved -> !saved.isBlank())
                .map(saved -> jsonConverter.fromJson(saved, RaFallPlayer.class));
    }

    public List<RaFallPlayer> findAllByRoomId(String roomId) {
        Set<String> keys = redisOperator.getKeys(RaFallRedisKeys.getPlayerKeyPattern(roomId));
        if (keys == null || keys.isEmpty()) {
            return List.of();
        }

        return keys.stream()
                .map(redisOperator::getValue)
                .filter(value -> value != null && !value.isBlank())
                .map(value -> jsonConverter.fromJson(value, RaFallPlayer.class))
                .sorted(Comparator.comparing(RaFallPlayer::userId))
                .toList();
    }

    public void save(String roomId, RaFallPlayer player) {
        redisOperator.setValue(
                RaFallRedisKeys.getPlayerKey(roomId, player.userId()),
                jsonConverter.toJson(player),
                EXPIRATION
        );
    }
}
