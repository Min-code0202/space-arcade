package com.ssafy.be.domain.room.repository;

import com.ssafy.be.domain.room.model.TotalScore;
import com.ssafy.be.domain.room.util.RoomRedisKeys;
import com.ssafy.be.global.infra.redis.RedisOperator;
import lombok.RequiredArgsConstructor;
import org.springframework.data.redis.core.ZSetOperations;
import org.springframework.stereotype.Repository;

import java.time.Duration;
import java.util.List;
import java.util.Set;
import java.util.concurrent.TimeUnit;

@RequiredArgsConstructor
@Repository
public class RoomTotalScoreRepository {
    // 1일 TTL — 정상 폭파 누락 시 영구 잔류 방지.
    private static final long TOTAL_SCORES_EXPIRATION_SECONDS = Duration.ofDays(1).toSeconds();

    private final RedisOperator redisOperator;

    public void save(String roomId, Long userId, double score) {
        String key = RoomRedisKeys.getTotalScoresKey(roomId);
        redisOperator.zIncrBy(key, score, userId.toString());
        // ZINCRBY로 새로 만들어진 key엔 TTL이 없으므로 매번 보장 (idempotent).
        redisOperator.setExpire(key, TOTAL_SCORES_EXPIRATION_SECONDS, TimeUnit.SECONDS);
    }

    public List<TotalScore> findAllRanked(String roomId) {
        String key = RoomRedisKeys.getTotalScoresKey(roomId);

        Set<ZSetOperations.TypedTuple<String>> tuples = redisOperator.zRevRangeWithScores(key, 0, -1);

        return tuples.stream()
                .filter(tuple -> tuple.getValue() != null)
                .map(tuple -> TotalScore.of(Long.parseLong(tuple.getValue()), tuple.getScore()))
                .toList();
    }

    public void delete(String roomId) {
        String key = RoomRedisKeys.getTotalScoresKey(roomId);
        redisOperator.delete(key);
    }
}