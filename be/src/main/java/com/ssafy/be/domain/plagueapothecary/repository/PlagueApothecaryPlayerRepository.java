package com.ssafy.be.domain.plagueapothecary.repository;

import com.ssafy.be.domain.plagueapothecary.model.PlagueApothecaryPlayer;
import com.ssafy.be.domain.plagueapothecary.util.PlagueApothecaryRedisKeys;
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
public class PlagueApothecaryPlayerRepository {
    private static final Duration EXPIRATION = Duration.ofDays(1);

    private final RedisOperator redisOperator;
    private final JsonConverter jsonConverter;

    public Optional<PlagueApothecaryPlayer> findByRoomIdAndUserId(String roomId, Long userId) {
        String value = redisOperator.getValue(PlagueApothecaryRedisKeys.getPlayerKey(roomId, userId));
        return Optional.ofNullable(value)
                .filter(saved -> !saved.isBlank())
                .map(saved -> jsonConverter.fromJson(saved, PlagueApothecaryPlayer.class));
    }

    public List<PlagueApothecaryPlayer> findAllByRoomId(String roomId) {
        Set<String> keys = redisOperator.getKeys(PlagueApothecaryRedisKeys.getPlayerKeyPattern(roomId));
        if (keys == null || keys.isEmpty()) {
            return List.of();
        }

        return keys.stream()
                .map(redisOperator::getValue)
                .filter(value -> value != null && !value.isBlank())
                .map(value -> jsonConverter.fromJson(value, PlagueApothecaryPlayer.class))
                .sorted(Comparator.comparing(PlagueApothecaryPlayer::userId))
                .toList();
    }

    public void save(String roomId, PlagueApothecaryPlayer player) {
        redisOperator.setValue(
                PlagueApothecaryRedisKeys.getPlayerKey(roomId, player.userId()),
                jsonConverter.toJson(player),
                EXPIRATION
        );
    }
}
