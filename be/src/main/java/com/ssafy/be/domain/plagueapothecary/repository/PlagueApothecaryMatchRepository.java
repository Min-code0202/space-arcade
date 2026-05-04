package com.ssafy.be.domain.plagueapothecary.repository;

import com.ssafy.be.domain.plagueapothecary.model.PlagueApothecaryMatch;
import com.ssafy.be.domain.plagueapothecary.util.PlagueApothecaryRedisKeys;
import com.ssafy.be.global.infra.redis.RedisOperator;
import com.ssafy.be.global.util.JsonConverter;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Repository;

import java.time.Duration;
import java.util.Optional;

@RequiredArgsConstructor
@Repository
public class PlagueApothecaryMatchRepository {
    private static final Duration EXPIRATION = Duration.ofDays(1);

    private final RedisOperator redisOperator;
    private final JsonConverter jsonConverter;

    public Optional<PlagueApothecaryMatch> findByRoomId(String roomId) {
        String value = redisOperator.getValue(PlagueApothecaryRedisKeys.getMatchKey(roomId));
        return Optional.ofNullable(value)
                .filter(saved -> !saved.isBlank())
                .map(saved -> jsonConverter.fromJson(saved, PlagueApothecaryMatch.class));
    }

    public void save(PlagueApothecaryMatch match) {
        redisOperator.setValue(
                PlagueApothecaryRedisKeys.getMatchKey(match.roomId()),
                jsonConverter.toJson(match),
                EXPIRATION
        );
    }
}
