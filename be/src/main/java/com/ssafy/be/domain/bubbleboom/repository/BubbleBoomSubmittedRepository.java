package com.ssafy.be.domain.bubbleboom.repository;

import com.ssafy.be.domain.bubbleboom.util.BubbleBoomRedisKeys;
import com.ssafy.be.global.infra.redis.RedisOperator;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Repository;

import java.util.concurrent.TimeUnit;

@RequiredArgsConstructor
@Repository
public class BubbleBoomSubmittedRepository {
    public static final long SUBMITTED_EXPIRATION = 300000;
    private final RedisOperator redisOperator;

    public boolean existsBy(String roomId, Long userId) {
        return redisOperator.setIsMember(
                BubbleBoomRedisKeys.getSubmittedKey(roomId),
                String.valueOf(userId)
        );
    }

    public long count(String roomId) {
        return redisOperator.setSize(BubbleBoomRedisKeys.getSubmittedKey(roomId));
    }

    public void save(String roomId, Long userId) {
        String key = BubbleBoomRedisKeys.getSubmittedKey(roomId);

        redisOperator.setAdd(key, String.valueOf(userId));

        redisOperator.setExpire(key, SUBMITTED_EXPIRATION, TimeUnit.MILLISECONDS);
    }

    public void delete(String roomId) {
        redisOperator.delete(BubbleBoomRedisKeys.getSubmittedKey(roomId));
    }
}
