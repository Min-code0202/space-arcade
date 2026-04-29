package com.ssafy.be.domain.mztyping.repository;

import com.ssafy.be.domain.mztyping.util.MZTypingRedisKeys;
import com.ssafy.be.global.infra.redis.RedisOperator;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Repository;

import java.util.concurrent.TimeUnit;

@RequiredArgsConstructor
@Repository
public class MZTypingSubmittedRepository {
    public static final long ROUND_EXPIRATION = 20000;
    private final RedisOperator redisOperator;

    public boolean existsBy(String roomId, int roundNumber, Long userId) {
        return redisOperator.setIsMember(
                MZTypingRedisKeys.getSubmittedKey(roomId, roundNumber),
                String.valueOf(userId)
        );
    }

    public void save(String roomId, int roundNumber, Long userId) {
        String key = MZTypingRedisKeys.getSubmittedKey(roomId, roundNumber);

        redisOperator.setAdd(key, String.valueOf(userId));

        redisOperator.setExpire(key, ROUND_EXPIRATION, TimeUnit.MILLISECONDS);
    }

    public void delete(String roomId, int roundNumber) {
        String key = MZTypingRedisKeys.getSubmittedKey(roomId, roundNumber);

        redisOperator.delete(key);
    }
}
