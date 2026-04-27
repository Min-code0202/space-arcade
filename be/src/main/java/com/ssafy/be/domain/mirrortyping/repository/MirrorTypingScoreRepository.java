package com.ssafy.be.domain.mirrortyping.repository;

import com.ssafy.be.domain.mirrortyping.util.MirrorTypingRedisKeys;
import com.ssafy.be.domain.room.model.TotalScore;
import com.ssafy.be.global.infra.redis.RedisOperator;
import com.ssafy.be.global.util.JsonConverter;
import lombok.RequiredArgsConstructor;
import org.springframework.data.redis.core.ZSetOperations;
import org.springframework.stereotype.Repository;

import java.util.List;
import java.util.Set;

@RequiredArgsConstructor
@Repository
public class MirrorTypingScoreRepository {
    private final RedisOperator redisOperator;
    private final JsonConverter jsonConverter;

    public void save(String roomId, Long userId, double score) {
        String key = MirrorTypingRedisKeys.getScoresKey(roomId);
        redisOperator.zIncrBy(key, score, userId.toString());
    }

    public List<TotalScore> findAllRanked(String roomId) {
        String key = MirrorTypingRedisKeys.getScoresKey(roomId);
        Set<ZSetOperations.TypedTuple<String>> tuples = redisOperator.zRevRangeWithScores(key, 0, -1);

        return tuples.stream()
                .map(tuple -> jsonConverter.convert(tuple, TotalScore.class))
                .toList();
    }

    public void delete(String roomId) {
        redisOperator.delete(MirrorTypingRedisKeys.getScoresKey(roomId));
    }
}
