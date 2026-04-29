package com.ssafy.be.domain.room.repository;

import com.ssafy.be.domain.room.model.TotalScore;
import com.ssafy.be.domain.room.util.RoomRedisKeys;
import com.ssafy.be.global.infra.redis.RedisOperator;
import lombok.RequiredArgsConstructor;
import org.springframework.data.redis.core.ZSetOperations;
import org.springframework.stereotype.Repository;

import java.util.List;
import java.util.Set;

@RequiredArgsConstructor
@Repository
public class RoomTotalScoreRepository {
    private final RedisOperator redisOperator;

    public void save(String roomId, Long userId, double score) {
        String key = RoomRedisKeys.getTotalScoresKey(roomId);
        redisOperator.zIncrBy(key, score, userId.toString());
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