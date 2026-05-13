package com.ssafy.be.domain.spellcasting.repository;

import com.ssafy.be.domain.spellcasting.model.SpellCastingMatch;
import com.ssafy.be.domain.spellcasting.util.SpellCastingRedisKeys;
import com.ssafy.be.global.infra.redis.RedisOperator;
import com.ssafy.be.global.util.JsonConverter;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Repository;

import java.time.Duration;
import java.util.Optional;

@RequiredArgsConstructor
@Repository
public class SpellCastingMatchRepository {
    private static final Duration EXPIRATION = Duration.ofHours(1);

    private final RedisOperator redisOperator;
    private final JsonConverter jsonConverter;

    public Optional<SpellCastingMatch> findByRoomId(String roomId) {
        String key = SpellCastingRedisKeys.getMatchKey(roomId);
        String value = redisOperator.getValue(key);
        return Optional.ofNullable(value)
                .filter(saved -> !saved.isBlank())
                .map(saved -> jsonConverter.fromJson(saved, SpellCastingMatch.class));
    }

    public void save(SpellCastingMatch match) {
        redisOperator.setValue(
                SpellCastingRedisKeys.getMatchKey(match.roomId()),
                jsonConverter.toJson(match),
                EXPIRATION
        );
    }

    public void delete(String roomId) {
        redisOperator.delete(SpellCastingRedisKeys.getMatchKey(roomId));
    }
}
