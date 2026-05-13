package com.ssafy.be.domain.drilldown.repository;

import com.ssafy.be.domain.drilldown.model.DrillDownMatch;
import com.ssafy.be.domain.drilldown.util.DrillDownRedisKeys;
import com.ssafy.be.global.infra.redis.RedisOperator;
import com.ssafy.be.global.util.JsonConverter;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Repository;

import java.time.Duration;
import java.util.Optional;

@RequiredArgsConstructor
@Repository
public class DrillDownMatchRepository {
    private static final Duration EXPIRATION = Duration.ofDays(1);

    private final RedisOperator redisOperator;
    private final JsonConverter jsonConverter;

    public Optional<DrillDownMatch> findByRoomId(String roomId) {
        String value = redisOperator.getValue(DrillDownRedisKeys.getMatchKey(roomId));
        return Optional.ofNullable(value)
                .filter(saved -> !saved.isBlank())
                .map(saved -> jsonConverter.fromJson(saved, DrillDownMatch.class));
    }

    public void save(DrillDownMatch match) {
        redisOperator.setValue(
                DrillDownRedisKeys.getMatchKey(match.roomId()),
                jsonConverter.toJson(match),
                EXPIRATION
        );
    }
}
