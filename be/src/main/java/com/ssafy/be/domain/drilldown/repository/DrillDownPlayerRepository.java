package com.ssafy.be.domain.drilldown.repository;

import com.ssafy.be.domain.drilldown.model.DrillDownPlayer;
import com.ssafy.be.domain.drilldown.util.DrillDownRedisKeys;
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
public class DrillDownPlayerRepository {
    private static final Duration EXPIRATION = Duration.ofDays(1);

    private final RedisOperator redisOperator;
    private final JsonConverter jsonConverter;

    public Optional<DrillDownPlayer> findByRoomIdAndUserId(String roomId, Long userId) {
        String value = redisOperator.getValue(DrillDownRedisKeys.getPlayerKey(roomId, userId));
        return Optional.ofNullable(value)
                .filter(saved -> !saved.isBlank())
                .map(saved -> jsonConverter.fromJson(saved, DrillDownPlayer.class));
    }

    public List<DrillDownPlayer> findAllByRoomId(String roomId) {
        Set<String> keys = redisOperator.getKeys(DrillDownRedisKeys.getPlayerKeyPattern(roomId));
        if (keys == null || keys.isEmpty()) {
            return List.of();
        }

        return keys.stream()
                .map(redisOperator::getValue)
                .filter(value -> value != null && !value.isBlank())
                .map(value -> jsonConverter.fromJson(value, DrillDownPlayer.class))
                .sorted(Comparator.comparing(DrillDownPlayer::userId))
                .toList();
    }

    public void save(String roomId, DrillDownPlayer player) {
        redisOperator.setValue(
                DrillDownRedisKeys.getPlayerKey(roomId, player.userId()),
                jsonConverter.toJson(player),
                EXPIRATION
        );
    }
}
