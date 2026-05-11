package com.ssafy.be.domain.elementclash.repository;

import com.ssafy.be.domain.elementclash.model.ElementClashMatch;
import com.ssafy.be.domain.elementclash.util.ElementClashRedisKeys;
import com.ssafy.be.global.infra.redis.RedisOperator;
import com.ssafy.be.global.util.JsonConverter;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Repository;

import java.time.Duration;
import java.util.Optional;

@RequiredArgsConstructor
@Repository
public class ElementClashMatchRepository {
    private static final Duration EXPIRATION = Duration.ofDays(1);

    private final RedisOperator redisOperator;
    private final JsonConverter jsonConverter;

    public Optional<ElementClashMatch> findByRoomId(String roomId) {
        String key = ElementClashRedisKeys.getMatchKey(roomId);
        String value = redisOperator.getValue(key);

        return Optional.ofNullable(value)
                .filter(saved -> !saved.isBlank())
                .map(saved -> jsonConverter.fromJson(saved, ElementClashMatch.class));
    }

    public void save(ElementClashMatch match) {
        redisOperator.setValue(
                ElementClashRedisKeys.getMatchKey(match.roomId()),
                jsonConverter.toJson(match),
                EXPIRATION
        );
    }
}
