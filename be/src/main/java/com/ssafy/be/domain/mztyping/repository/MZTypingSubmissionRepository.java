package com.ssafy.be.domain.mztyping.repository;

import com.ssafy.be.domain.mztyping.model.Submission;
import com.ssafy.be.domain.mztyping.util.MZTypingRedisKeys;
import com.ssafy.be.global.infra.redis.RedisOperator;
import com.ssafy.be.global.util.JsonConverter;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Repository;

import java.util.Comparator;
import java.util.List;
import java.util.Map;
import java.util.concurrent.TimeUnit;

@RequiredArgsConstructor
@Repository
public class MZTypingSubmissionRepository {
    public static final long ROUND_EXPIRATION = 200000;
    private final RedisOperator redisOperator;
    private final JsonConverter jsonConverter;

    public void save(String roomId, int roundNumber, Submission submission) {
        String key = MZTypingRedisKeys.getSubmissionsKey(roomId, roundNumber);

        redisOperator.putHashEntry(
                key,
                String.valueOf(submission.userId()),
                jsonConverter.toJson(submission)
        );

        redisOperator.setExpire(key, ROUND_EXPIRATION, TimeUnit.MILLISECONDS);
    }

    public List<Submission> findTopN(String roomId, int roundNumber, int topN) {
        return findAll(roomId, roundNumber).stream()
                .sorted(Comparator.comparingInt(Submission::score).reversed()
                        .thenComparingLong(Submission::userId))
                .limit(topN)
                .toList();
    }

    public List<Submission> findAll(String roomId, int roundNumber) {
        String key = MZTypingRedisKeys.getSubmissionsKey(roomId, roundNumber);

        Map<Object, Object> entries = redisOperator.getHashEntries(key);
        if (entries == null || entries.isEmpty()) {
            return List.of();
        }

        return entries.values().stream()
                .map(v -> jsonConverter.convert(String.valueOf(v), Submission.class))
                .toList();
    }

    public boolean existsForUser(String roomId, int roundNumber, long userId) {
        String key = MZTypingRedisKeys.getSubmissionsKey(roomId, roundNumber);
        return redisOperator.hashHasField(key, String.valueOf(userId));
    }

    public void delete(String roomId, int roundNumber) {
        String key = MZTypingRedisKeys.getSubmissionsKey(roomId, roundNumber);

        redisOperator.delete(key);
    }
}
