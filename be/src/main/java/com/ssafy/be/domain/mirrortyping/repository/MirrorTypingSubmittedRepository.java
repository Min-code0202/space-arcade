package com.ssafy.be.domain.mirrortyping.repository;

import com.ssafy.be.domain.mirrortyping.util.MirrorTypingRedisKeys;
import com.ssafy.be.global.infra.redis.RedisOperator;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Repository;

import java.util.concurrent.TimeUnit;

@RequiredArgsConstructor
@Repository
public class MirrorTypingSubmittedRepository {
    public static final long SUBMITTED_EXPIRATION = 300000;
    private final RedisOperator redisOperator;

    public boolean existsBy(String roomId, Long userId) {
        return redisOperator.setIsMember(
                MirrorTypingRedisKeys.getSubmittedKey(roomId),
                String.valueOf(userId)
        );
    }

    public void save(String roomId, Long userId) {
        String key = MirrorTypingRedisKeys.getSubmittedKey(roomId);

        redisOperator.setAdd(key, String.valueOf(userId));

        redisOperator.setExpire(key, SUBMITTED_EXPIRATION, TimeUnit.MILLISECONDS);
    }

    public long count(String roomId) {
        return redisOperator.setSize(MirrorTypingRedisKeys.getSubmittedKey(roomId));
    }

    public void delete(String roomId) {
        redisOperator.delete(MirrorTypingRedisKeys.getSubmittedKey(roomId));
    }
}
