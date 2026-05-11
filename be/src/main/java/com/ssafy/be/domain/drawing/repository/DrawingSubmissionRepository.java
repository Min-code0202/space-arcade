package com.ssafy.be.domain.drawing.repository;

import com.ssafy.be.domain.drawing.model.DrawingSubmission;
import com.ssafy.be.domain.drawing.util.DrawingRedisKeys;
import com.ssafy.be.global.infra.redis.RedisOperator;
import com.ssafy.be.global.util.JsonConverter;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Repository;

import java.util.List;
import java.util.Map;
import java.util.concurrent.TimeUnit;

@RequiredArgsConstructor
@Repository
public class DrawingSubmissionRepository {
    /** 라운드 전체 + grace + 다음 라운드 시작 전까지 유지 */
    public static final long ROUND_EXPIRATION = 300_000;
    private final RedisOperator redisOperator;
    private final JsonConverter jsonConverter;

    public void save(String roomId, int roundNumber, DrawingSubmission submission) {
        String key = DrawingRedisKeys.getSubmissionsKey(roomId, roundNumber);
        redisOperator.putHashEntry(
                key,
                String.valueOf(submission.userId()),
                jsonConverter.toJson(submission)
        );
        redisOperator.setExpire(key, ROUND_EXPIRATION, TimeUnit.MILLISECONDS);
    }

    public List<DrawingSubmission> findAll(String roomId, int roundNumber) {
        String key = DrawingRedisKeys.getSubmissionsKey(roomId, roundNumber);
        Map<Object, Object> entries = redisOperator.getHashEntries(key);
        if (entries == null || entries.isEmpty()) {
            return List.of();
        }
        return entries.values().stream()
                .map(v -> jsonConverter.convert(String.valueOf(v), DrawingSubmission.class))
                .toList();
    }

    public boolean existsForUser(String roomId, int roundNumber, long userId) {
        String key = DrawingRedisKeys.getSubmissionsKey(roomId, roundNumber);
        return redisOperator.hashHasField(key, String.valueOf(userId));
    }

    public void delete(String roomId, int roundNumber) {
        redisOperator.delete(DrawingRedisKeys.getSubmissionsKey(roomId, roundNumber));
    }
}
