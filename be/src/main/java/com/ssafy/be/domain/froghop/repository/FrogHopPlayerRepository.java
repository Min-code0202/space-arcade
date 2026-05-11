package com.ssafy.be.domain.froghop.repository;

import com.ssafy.be.domain.froghop.model.FrogHopPlayer;
import com.ssafy.be.domain.froghop.util.FrogHopRedisKeys;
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
public class FrogHopPlayerRepository {
    private static final Duration EXPIRATION = Duration.ofDays(1);

    private final RedisOperator redisOperator;
    private final JsonConverter jsonConverter;

    public Optional<FrogHopPlayer> findByRoomIdAndUserId(String roomId, Long userId) {
        String key = FrogHopRedisKeys.getPlayerKey(roomId, userId);
        String value = redisOperator.getValue(key);

        return Optional.ofNullable(value)
                .filter(saved -> !saved.isBlank())
                .map(saved -> jsonConverter.fromJson(saved, FrogHopPlayer.class));
    }

    public List<FrogHopPlayer> findAllByRoomId(String roomId) {
        Set<String> keys = redisOperator.getKeys(FrogHopRedisKeys.getPlayerKeyPattern(roomId));
        if (keys == null || keys.isEmpty()) {
            return List.of();
        }

        return keys.stream()
                .map(redisOperator::getValue)
                .filter(value -> value != null && !value.isBlank())
                .map(value -> jsonConverter.fromJson(value, FrogHopPlayer.class))
                .sorted(Comparator.comparing(FrogHopPlayer::userId))
                .toList();
    }

    public void save(String roomId, FrogHopPlayer player) {
        redisOperator.setValue(
                FrogHopRedisKeys.getPlayerKey(roomId, player.userId()),
                jsonConverter.toJson(player),
                EXPIRATION
        );
    }
}
