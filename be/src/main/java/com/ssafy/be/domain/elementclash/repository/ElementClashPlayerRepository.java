package com.ssafy.be.domain.elementclash.repository;

import com.ssafy.be.domain.elementclash.model.ElementClashPlayer;
import com.ssafy.be.domain.elementclash.util.ElementClashRedisKeys;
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
public class ElementClashPlayerRepository {
    private static final Duration EXPIRATION = Duration.ofDays(1);

    private final RedisOperator redisOperator;
    private final JsonConverter jsonConverter;

    public Optional<ElementClashPlayer> findByRoomIdAndUserId(String roomId, Long userId) {
        String key = ElementClashRedisKeys.getPlayerKey(roomId, userId);
        String value = redisOperator.getValue(key);

        return Optional.ofNullable(value)
                .filter(saved -> !saved.isBlank())
                .map(saved -> jsonConverter.fromJson(saved, ElementClashPlayer.class));
    }

    public List<ElementClashPlayer> findAllByRoomId(String roomId) {
        Set<String> keys = redisOperator.getKeys(ElementClashRedisKeys.getPlayerKeyPattern(roomId));
        if (keys == null || keys.isEmpty()) {
            return List.of();
        }

        return keys.stream()
                .map(redisOperator::getValue)
                .filter(value -> value != null && !value.isBlank())
                .map(value -> jsonConverter.fromJson(value, ElementClashPlayer.class))
                .sorted(Comparator.comparing(ElementClashPlayer::userId))
                .toList();
    }

    public void save(String roomId, ElementClashPlayer player) {
        redisOperator.setValue(
                ElementClashRedisKeys.getPlayerKey(roomId, player.userId()),
                jsonConverter.toJson(player),
                EXPIRATION
        );
    }
}
