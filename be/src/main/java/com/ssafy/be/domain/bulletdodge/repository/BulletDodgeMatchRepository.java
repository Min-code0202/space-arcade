package com.ssafy.be.domain.bulletdodge.repository;

import com.ssafy.be.domain.bulletdodge.model.BulletDodgeMatch;
import com.ssafy.be.domain.bulletdodge.util.BulletDodgeRedisKeys;
import com.ssafy.be.global.infra.redis.RedisOperator;
import com.ssafy.be.global.util.JsonConverter;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Repository;

import java.time.Duration;
import java.util.Optional;

@RequiredArgsConstructor
@Repository
public class BulletDodgeMatchRepository {
    private static final Duration EXPIRATION = Duration.ofHours(1);

    private final RedisOperator redisOperator;
    private final JsonConverter jsonConverter;

    public Optional<BulletDodgeMatch> findByRoomId(String roomId) {
        String key = BulletDodgeRedisKeys.getMatchKey(roomId);
        String value = redisOperator.getValue(key);
        return Optional.ofNullable(value)
                .filter(saved -> !saved.isBlank())
                .map(saved -> jsonConverter.fromJson(saved, BulletDodgeMatch.class));
    }

    public void save(BulletDodgeMatch match) {
        redisOperator.setValue(
                BulletDodgeRedisKeys.getMatchKey(match.roomId()),
                jsonConverter.toJson(match),
                EXPIRATION
        );
    }

    public void delete(String roomId) {
        redisOperator.delete(BulletDodgeRedisKeys.getMatchKey(roomId));
    }
}
