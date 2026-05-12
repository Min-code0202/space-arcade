package com.ssafy.be.domain.room.repository;

import com.ssafy.be.domain.room.util.RoomRedisKeys;
import com.ssafy.be.global.infra.redis.RedisOperator;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Repository;

import java.time.Duration;

@RequiredArgsConstructor
@Repository
public class RoomMetricsRepository {
    private static final Duration METRIC_EXPIRATION = Duration.ofMillis(86400000);

    private final RedisOperator redisOperator;

    public long incrementJoinCount(String roomId) {
        return redisOperator.increment(RoomRedisKeys.getRoomJoinCountKey(roomId));
    }

    public void addUniqueUser(String roomId, Long userId) {
        redisOperator.setAdd(RoomRedisKeys.getRoomUniqueUsersKey(roomId), userId.toString());
    }

    public void updateMaxConcurrent(String roomId, int currentCount) {
        String key = RoomRedisKeys.getRoomMaxConcurrentKey(roomId);
        String stored = redisOperator.getValue(key);
        int storedMax = stored == null ? 0 : Integer.parseInt(stored);
        if (currentCount > storedMax) {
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
