package com.ssafy.be.domain.dashdash.repository;

import com.ssafy.be.domain.dashdash.model.DashPlayer;
import com.ssafy.be.domain.dashdash.util.DashRedisKeys;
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
public class DashPlayerRepository {
    private static final Duration EXPIRATION = Duration.ofDays(1);

    private final RedisOperator redisOperator;
    private final JsonConverter jsonConverter;

    public Optional<DashPlayer> findByRoomIdAndUserId(String roomId, Long userId) {
        String value = redisOperator.getValue(DashRedisKeys.getPlayerKey(roomId, userId));
        return Optional.ofNullable(value)
                .filter(v -> !v.isBlank())
                .map(v -> jsonConverter.fromJson(v, DashPlayer.class));
    }

    public List<DashPlayer> findAllByRoomId(String roomId) {
        Set<String> keys = redisOperator.getKeys(DashRedisKeys.getPlayerKeyPattern(roomId));
        if (keys == null || keys.isEmpty()) {
            return List.of();
        }
        return keys.stream()
                .map(redisOperator::getValue)
                .filter(v -> v != null && !v.isBlank())
                .map(v -> jsonConverter.fromJson(v, DashPlayer.class))
                .sorted(Comparator.comparing(DashPlayer::userId))
                .toList();
    }

    public void save(String roomId, DashPlayer player) {
        redisOperator.setValue(
                DashRedisKeys.getPlayerKey(roomId, player.userId()),
                jsonConverter.toJson(player),
                EXPIRATION
        );
    }
}
