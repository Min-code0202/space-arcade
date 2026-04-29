package com.ssafy.be.domain.mztyping.repository;

import com.fasterxml.jackson.core.type.TypeReference;
import com.ssafy.be.domain.mztyping.model.Round;
import com.ssafy.be.domain.mztyping.util.MZTypingRedisKeys;
import com.ssafy.be.global.infra.redis.RedisOperator;
import com.ssafy.be.global.util.JsonConverter;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Repository;

import java.util.Map;
import java.util.Optional;
import java.util.concurrent.TimeUnit;

@RequiredArgsConstructor
@Repository
public class MZTypingRoundRepository {
    public static final long ROUND_EXPIRATION = 20000;
    private final RedisOperator redisOperator;
    private final JsonConverter jsonConverter;

    public void save(String roomId, Round round) {
        String key = MZTypingRedisKeys.getRoundKey(roomId);

        Map<String, String> roundData = Map.of(
                "roundNumber", String.valueOf(round.roundNumber()),
                "totalRounds", String.valueOf(round.totalRounds()),
                "timeLimitSec", String.valueOf(round.timeLimitSec()),
                "startedAt", round.startedAt().toString()
        );

        redisOperator.putHashEntries(
                key,
                roundData
        );

        redisOperator.setExpire(
                key,
                ROUND_EXPIRATION,
                TimeUnit.MILLISECONDS
        );
    }

    public Optional<Round> findById(String roomId) {
        String key = MZTypingRedisKeys.getRoundKey(roomId);

        return Optional.ofNullable(redisOperator.getHashEntries(key))
                .filter(map -> !map.isEmpty())
                .map(map -> jsonConverter.convert(map, new TypeReference<Map<String, String>>() {}))
                .map(round -> Round.builder()
                        .roundNumber(Integer.parseInt(round.get("roundNumber")))
                        .totalRounds(Integer.parseInt(round.get("totalRounds")))
                        .words(java.util.List.of())
                        .timeLimitSec(Integer.parseInt(round.get("timeLimitSec")))
                        .startedAt(java.time.LocalDateTime.parse(round.get("startedAt")))
                        .build()
                );
    }

    public void delete(String roomId) {
        String key = MZTypingRedisKeys.getRoundKey(roomId);

        redisOperator.delete(key);
    }
}



