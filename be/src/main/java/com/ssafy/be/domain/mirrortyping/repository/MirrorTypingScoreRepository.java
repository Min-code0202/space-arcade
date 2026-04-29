package com.ssafy.be.domain.mirrortyping.repository;

import com.ssafy.be.domain.mirrortyping.util.MirrorTypingRedisKeys;
import com.ssafy.be.domain.room.model.TotalScore;
import com.ssafy.be.global.infra.redis.RedisOperator;
import lombok.RequiredArgsConstructor;
import org.springframework.data.redis.core.ZSetOperations;
import org.springframework.stereotype.Repository;

import java.util.List;
import java.util.Set;

@RequiredArgsConstructor
@Repository
public class MirrorTypingScoreRepository {
    private final RedisOperator redisOperator;

    public void save(String roomId, Long userId, double score) {
        String key = MirrorTypingRedisKeys.getScoresKey(roomId);
        redisOperator.zIncrBy(key, score, userId.toString());
    }

    public List<TotalScore> findAllRanked(String roomId) {
        String key = MirrorTypingRedisKeys.getScoresKey(roomId);
        Set<ZSetOperations.TypedTuple<String>> tuples = redisOperator.zRevRangeWithScores(key, 0, -1);

        return tuples.stream()
                .filter(tuple -> tuple.getValue() != null)
                .map(tuple -> TotalScore.of(Long.parseLong(tuple.getValue()), tuple.getScore()))
                .toList();
    }

    public void delete(String roomId) {
        redisOperator.delete(MirrorTypingRedisKeys.getScoresKey(roomId));
    }
}
