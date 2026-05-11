package com.ssafy.be.domain.drawing.repository;

import com.fasterxml.jackson.core.type.TypeReference;
import com.ssafy.be.domain.drawing.model.DrawingRound;
import com.ssafy.be.domain.drawing.util.DrawingRedisKeys;
import com.ssafy.be.global.infra.redis.RedisOperator;
import com.ssafy.be.global.util.JsonConverter;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Repository;

import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.concurrent.TimeUnit;

@RequiredArgsConstructor
@Repository
public class DrawingRoundRepository {
    /** 한 게임 전체(5라운드)보다 길게 유지. 라운드 평균 20s + GO 4s + 라운드 간 5s × 5 = ~150s. */
    public static final long ROUND_EXPIRATION = 300_000;
    private final RedisOperator redisOperator;
    private final JsonConverter jsonConverter;

    public void save(String roomId, DrawingRound round) {
        String key = DrawingRedisKeys.getRoundKey(roomId);

        Map<String, String> roundData = new HashMap<>();
        roundData.put("roundNumber", String.valueOf(round.roundNumber()));
        roundData.put("totalRounds", String.valueOf(round.totalRounds()));
        roundData.put("timeLimitSec", String.valueOf(round.timeLimitSec()));
        roundData.put("startedAt", round.startedAt().toString());
        roundData.put("target", round.target());
        roundData.put("allTargets", jsonConverter.toJson(round.allTargets()));

        redisOperator.putHashEntries(key, roundData);
        redisOperator.setExpire(key, ROUND_EXPIRATION, TimeUnit.MILLISECONDS);
    }

    public Optional<DrawingRound> findById(String roomId) {
        String key = DrawingRedisKeys.getRoundKey(roomId);

        return Optional.ofNullable(redisOperator.getHashEntries(key))
                .filter(map -> !map.isEmpty())
                .map(map -> jsonConverter.convert(map, new TypeReference<Map<String, String>>() {}))
                .map(round -> {
                    List<String> allTargets = List.of();
                    String allJson = round.get("allTargets");
                    if (allJson != null && !allJson.isBlank()) {
                        try {
                            allTargets = jsonConverter.fromJson(allJson, new TypeReference<List<String>>() {});
                        } catch (RuntimeException ignored) {
                            allTargets = List.of();
                        }
                    }
                    return DrawingRound.builder()
                            .roundNumber(Integer.parseInt(round.get("roundNumber")))
                            .totalRounds(Integer.parseInt(round.get("totalRounds")))
                            .target(round.get("target"))
                            .allTargets(allTargets)
                            .timeLimitSec(Integer.parseInt(round.get("timeLimitSec")))
                            .startedAt(java.time.LocalDateTime.parse(round.get("startedAt")))
                            .build();
                });
    }

    public void delete(String roomId) {
        redisOperator.delete(DrawingRedisKeys.getRoundKey(roomId));
    }
}
