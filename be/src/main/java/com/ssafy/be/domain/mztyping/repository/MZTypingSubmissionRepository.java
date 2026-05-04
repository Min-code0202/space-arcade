package com.ssafy.be.domain.mztyping.repository;

import com.ssafy.be.domain.mztyping.model.Submission;
import com.ssafy.be.domain.mztyping.util.MZTypingRedisKeys;
import com.ssafy.be.global.infra.redis.RedisOperator;
import com.ssafy.be.global.util.JsonConverter;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Repository;

import java.util.List;
import java.util.Set;
import java.util.concurrent.TimeUnit;

@RequiredArgsConstructor
@Repository
public class MZTypingSubmissionRepository {
    public static final long ROUND_EXPIRATION = 200000;
    private final RedisOperator redisOperator;
    private final JsonConverter jsonConverter;

    public void save(String roomId, int roundNumber, Submission submission) {
        String key = MZTypingRedisKeys.getSubmissionsKey(roomId, roundNumber);

        redisOperator.zAdd(key, submission.score(), jsonConverter.toJson(submission));

        redisOperator.setExpire(key, ROUND_EXPIRATION, TimeUnit.MILLISECONDS);
    }

    public List<Submission> findTopN(String roomId, int roundNumber, int topN) {
        String key = MZTypingRedisKeys.getSubmissionsKey(roomId, roundNumber);

        Set<String> members = redisOperator.zRevRange(key, 0, topN - 1);

        return members.stream()
                .map(json -> jsonConverter.convert(json, Submission.class))
                .toList();
    }

    public List<Submission> findAll(String roomId, int roundNumber) {
        String key = MZTypingRedisKeys.getSubmissionsKey(roomId, roundNumber);

        Set<String> members = redisOperator.zRevRange(key, 0, -1);

        return members.stream()
                .map(json -> jsonConverter.convert(json, Submission.class))
                .toList();
    }

    public boolean existsForUser(String roomId, int roundNumber, long userId) {
        return findAll(roomId, roundNumber).stream().anyMatch(s -> s.userId() == userId);
    }

    public void delete(String roomId, int roundNumber) {
        String key = MZTypingRedisKeys.getSubmissionsKey(roomId, roundNumber);

        redisOperator.delete(key);
    }
}
