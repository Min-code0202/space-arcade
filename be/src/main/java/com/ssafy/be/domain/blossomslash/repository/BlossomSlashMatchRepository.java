package com.ssafy.be.domain.blossomslash.repository;

import com.ssafy.be.domain.blossomslash.model.BlossomSlashMatch;
import com.ssafy.be.domain.blossomslash.util.BlossomSlashRedisKeys;
import com.ssafy.be.global.infra.redis.RedisOperator;
import com.ssafy.be.global.util.JsonConverter;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Repository;

import java.time.Duration;
import java.util.Optional;

@RequiredArgsConstructor
@Repository
public class BlossomSlashMatchRepository {
    private static final Duration EXPIRATION = Duration.ofDays(1);

    private final RedisOperator redisOperator;
    private final JsonConverter jsonConverter;

    public Optional<BlossomSlashMatch> findByRoomId(String roomId) {
        String value = redisOperator.getValue(BlossomSlashRedisKeys.getMatchKey(roomId));
        return Optional.ofNullable(value)
                .filter(saved -> !saved.isBlank())
                .map(saved -> jsonConverter.fromJson(saved, BlossomSlashMatch.class));
    }

    public void save(BlossomSlashMatch match) {
        redisOperator.setValue(
                BlossomSlashRedisKeys.getMatchKey(match.roomId()),
                jsonConverter.toJson(match),
                EXPIRATION
        );
    }
}
