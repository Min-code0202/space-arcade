package com.ssafy.be.domain.mztyping.repository;

import com.fasterxml.jackson.core.type.TypeReference;
import com.ssafy.be.domain.mztyping.model.Round;
import com.ssafy.be.domain.mztyping.util.MZTypingRedisKeys;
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
public class MZTypingRoundRepository {
    /** 라운드(동기·GO·60s 플레이)보다 길게 유지 */
    public static final long ROUND_EXPIRATION = 120_000;
    private final RedisOperator redisOperator;
    private final JsonConverter jsonConverter;

    public void save(String roomId, Round round) {
        String key = MZTypingRedisKeys.getRoundKey(roomId);

        Map<String, String> roundData = new HashMap<>();
        roundData.put("roundNumber", String.valueOf(round.roundNumber()));
        roundData.put("totalRounds", String.valueOf(round.totalRounds()));
        roundData.put("timeLimitSec", String.valueOf(round.timeLimitSec()));
        roundData.put("startedAt", round.startedAt().toString());
        roundData.put("words", jsonConverter.toJson(round.words()));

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
                .map(round -> {
                    List<String> words = List.of();
                    String wordsJson = round.get("words");
                    if (wordsJson != null && !wordsJson.isBlank()) {
                        try {
                            words = jsonConverter.fromJson(wordsJson, new TypeReference<List<String>>() {});
                        } catch (RuntimeException ignored) {
                            words = List.of();
                        }
                    }
                    return Round.builder()
                            .roundNumber(Integer.parseInt(round.get("roundNumber")))
                            .totalRounds(Integer.parseInt(round.get("totalRounds")))
                            .words(words)
                            .timeLimitSec(Integer.parseInt(round.get("timeLimitSec")))
                            .startedAt(java.time.LocalDateTime.parse(round.get("startedAt")))
                            .build();
                });
    }

    public void delete(String roomId) {
        String key = MZTypingRedisKeys.getRoundKey(roomId);

        redisOperator.delete(key);
    }
}



