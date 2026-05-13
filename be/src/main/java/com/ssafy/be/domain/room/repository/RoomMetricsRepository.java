package com.ssafy.be.domain.room.repository;

import com.ssafy.be.domain.room.util.RoomRedisKeys;
import com.ssafy.be.global.infra.redis.RedisOperator;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Repository;

import java.time.Duration;
import java.util.concurrent.TimeUnit;

@RequiredArgsConstructor
@Repository
public class RoomMetricsRepository {
    // 1일 TTL — 정상 폭파 누락(예외/배포 중 죽음) 시 redis에 영구 잔류하지 않도록 안전망.
    private static final Duration METRIC_EXPIRATION = Duration.ofDays(1);
    private static final long METRIC_EXPIRATION_SECONDS = METRIC_EXPIRATION.toSeconds();

    private final RedisOperator redisOperator;

    public long incrementJoinCount(String roomId) {
        String key = RoomRedisKeys.getRoomJoinCountKey(roomId);
        long value = redisOperator.increment(key);
        // INCR로 새로 만들어진 key엔 TTL이 없으므로 매번 보장 (idempotent).
        redisOperator.setExpire(key, METRIC_EXPIRATION_SECONDS, TimeUnit.SECONDS);
        return value;
    }

    public void addUniqueUser(String roomId, Long userId) {
        String key = RoomRedisKeys.getRoomUniqueUsersKey(roomId);
        redisOperator.setAdd(key, userId.toString());
        redisOperator.setExpire(key, METRIC_EXPIRATION_SECONDS, TimeUnit.SECONDS);
    }

    public void updateMaxConcurrent(String roomId, int currentCount) {
        String key = RoomRedisKeys.getRoomMaxConcurrentKey(roomId);
        String stored = redisOperator.getValue(key);
        int storedMax = stored == null ? 0 : Integer.parseInt(stored);
        if (currentCount > storedMax) {
            // setValue with Duration → 매 갱신마다 TTL 재설정됨.
            redisOperator.setValue(key, String.valueOf(currentCount), METRIC_EXPIRATION);
        }
    }

    public long getJoinCount(String roomId) {
        String value = redisOperator.getValue(RoomRedisKeys.getRoomJoinCountKey(roomId));
        return value == null ? 0L : Long.parseLong(value);
    }

    public long getUniqueUserCount(String roomId) {
        return redisOperator.setSize(RoomRedisKeys.getRoomUniqueUsersKey(roomId));
    }

    public int getMaxConcurrent(String roomId) {
        String value = redisOperator.getValue(RoomRedisKeys.getRoomMaxConcurrentKey(roomId));
        return value == null ? 0 : Integer.parseInt(value);
    }

    public void delete(String roomId) {
        redisOperator.delete(RoomRedisKeys.getRoomJoinCountKey(roomId));
        redisOperator.delete(RoomRedisKeys.getRoomUniqueUsersKey(roomId));
        redisOperator.delete(RoomRedisKeys.getRoomMaxConcurrentKey(roomId));
    }
}
