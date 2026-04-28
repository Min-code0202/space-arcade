package com.ssafy.be.domain.inthehexagon.repository;

import com.ssafy.be.domain.inthehexagon.model.HexagonPlayer;
import com.ssafy.be.domain.inthehexagon.util.HexagonRedisKeys;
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
public class HexagonPlayerRepository {
    private static final Duration EXPIRATION = Duration.ofDays(1);

    private final RedisOperator redisOperator;
    private final JsonConverter jsonConverter;

    public Optional<HexagonPlayer> findByRoomIdAndUserId(String roomId, Long userId) {
        String value = redisOperator.getValue(HexagonRedisKeys.getPlayerKey(roomId, userId));
        return Optional.ofNullable(value)
                .filter(v -> !v.isBlank())
                .map(v -> jsonConverter.fromJson(v, HexagonPlayer.class));
    }

    public List<HexagonPlayer> findAllByRoomId(String roomId) {
        Set<String> keys = redisOperator.getKeys(HexagonRedisKeys.getPlayerKeyPattern(roomId));
        if (keys == null || keys.isEmpty()) {
            return List.of();
        }
        return keys.stream()
                .map(redisOperator::getValue)
                .filter(v -> v != null && !v.isBlank())
                .map(v -> jsonConverter.fromJson(v, HexagonPlayer.class))
                .sorted(Comparator.comparing(HexagonPlayer::userId))
                .toList();
    }

    public void save(String roomId, HexagonPlayer player) {
        redisOperator.setValue(
                HexagonRedisKeys.getPlayerKey(roomId, player.userId()),
                jsonConverter.toJson(player),
                EXPIRATION
        );
    }
}
