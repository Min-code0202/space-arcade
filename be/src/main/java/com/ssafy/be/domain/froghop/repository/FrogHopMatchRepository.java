package com.ssafy.be.domain.froghop.repository;

import com.ssafy.be.domain.froghop.model.FrogHopMatch;
import com.ssafy.be.domain.froghop.util.FrogHopRedisKeys;
import com.ssafy.be.global.infra.redis.RedisOperator;
import com.ssafy.be.global.util.JsonConverter;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Repository;

import java.time.Duration;
import java.util.Optional;

@RequiredArgsConstructor
@Repository
public class FrogHopMatchRepository {
    private static final Duration EXPIRATION = Duration.ofDays(1);

    private final RedisOperator redisOperator;
    private final JsonConverter jsonConverter;

    public Optional<FrogHopMatch> findByRoomId(String roomId) {
        String key = FrogHopRedisKeys.getMatchKey(roomId);
        String value = redisOperator.getValue(key);

        return Optional.ofNullable(value)
                .filter(saved -> !saved.isBlank())
                .map(saved -> jsonConverter.fromJson(saved, FrogHopMatch.class));
    }

    public void save(FrogHopMatch match) {
        redisOperator.setValue(
                FrogHopRedisKeys.getMatchKey(match.roomId()),
                jsonConverter.toJson(match),
                EXPIRATION
        );
    }
}
