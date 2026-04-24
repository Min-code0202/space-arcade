package com.ssafy.be.domain.blossomslash.repository;

import com.ssafy.be.domain.blossomslash.model.BlossomSlashPlayer;
import com.ssafy.be.domain.blossomslash.util.BlossomSlashRedisKeys;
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
public class BlossomSlashPlayerRepository {
    private static final Duration EXPIRATION = Duration.ofDays(1);

    private final RedisOperator redisOperator;
    private final JsonConverter jsonConverter;

    public Optional<BlossomSlashPlayer> findByRoomIdAndUserId(String roomId, Long userId) {
        String value = redisOperator.getValue(BlossomSlashRedisKeys.getPlayerKey(roomId, userId));
        return Optional.ofNullable(value)
                .filter(saved -> !saved.isBlank())
                .map(saved -> jsonConverter.fromJson(saved, BlossomSlashPlayer.class));
    }

    public List<BlossomSlashPlayer> findAllByRoomId(String roomId) {
        Set<String> keys = redisOperator.getKeys(BlossomSlashRedisKeys.getPlayerKeyPattern(roomId));
        if (keys == null || keys.isEmpty()) {
            return List.of();
        }

        return keys.stream()
                .map(redisOperator::getValue)
                .filter(value -> value != null && !value.isBlank())
                .map(value -> jsonConverter.fromJson(value, BlossomSlashPlayer.class))
                .sorted(Comparator.comparing(BlossomSlashPlayer::userId))
                .toList();
    }

    public void save(String roomId, BlossomSlashPlayer player) {
        redisOperator.setValue(
                BlossomSlashRedisKeys.getPlayerKey(roomId, player.userId()),
                jsonConverter.toJson(player),
                EXPIRATION
        );
    }
}
