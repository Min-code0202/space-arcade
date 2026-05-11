package com.ssafy.be.domain.drawing.repository;

import com.ssafy.be.domain.drawing.util.DrawingRedisKeys;
import com.ssafy.be.global.infra.redis.RedisOperator;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Repository;

import java.util.concurrent.TimeUnit;

/**
 * 라운드별 제출 완료 사용자 ID 마킹 (중복 제출 방지용 Set).
 * TTL은 라운드 + grace 정도로 짧게 — 다음 라운드 진입 후엔 다른 키.
 */
@RequiredArgsConstructor
@Repository
public class DrawingSubmittedRepository {
    public static final long ROUND_EXPIRATION = 30_000;
    private final RedisOperator redisOperator;

    public boolean existsBy(String roomId, int roundNumber, Long userId) {
        return redisOperator.setIsMember(
                DrawingRedisKeys.getSubmittedKey(roomId, roundNumber),
                String.valueOf(userId)
        );
    }

    public void save(String roomId, int roundNumber, Long userId) {
        String key = DrawingRedisKeys.getSubmittedKey(roomId, roundNumber);
        redisOperator.setAdd(key, String.valueOf(userId));
        redisOperator.setExpire(key, ROUND_EXPIRATION, TimeUnit.MILLISECONDS);
    }

    public void delete(String roomId, int roundNumber) {
        redisOperator.delete(DrawingRedisKeys.getSubmittedKey(roomId, roundNumber));
    }
}
