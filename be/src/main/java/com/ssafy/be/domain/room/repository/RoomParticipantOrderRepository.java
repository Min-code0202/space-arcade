package com.ssafy.be.domain.room.repository;

import com.ssafy.be.domain.room.util.RoomRedisKeys;
import com.ssafy.be.global.infra.redis.RedisOperator;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Repository;

import java.util.Optional;
import java.util.concurrent.TimeUnit;

@RequiredArgsConstructor
@Repository
public class RoomParticipantOrderRepository {
    public static final long EXPIRATION = 86400000;
    private final RedisOperator redisOperator;

    public void save(String roomId, Long userId) {
        String key = RoomRedisKeys.getRoomParticipantOrderKey(roomId);

        redisOperator.listRightPush(key, String.valueOf(userId));

        redisOperator.setExpire(key, EXPIRATION, TimeUnit.MILLISECONDS);
    }

    public void delete(String roomId, Long userId) {
        String key = RoomRedisKeys.getRoomParticipantOrderKey(roomId);

        redisOperator.listRemove(key, String.valueOf(userId));
    }

    public Optional<Long> findFirst(String roomId) {
        String key = RoomRedisKeys.getRoomParticipantOrderKey(roomId);

        return Optional.ofNullable(redisOperator.listIndex(key, 0))
                .map(Long::parseLong);
    }

    public void deleteAll(String roomId) {
        String key = RoomRedisKeys.getRoomParticipantOrderKey(roomId);
        redisOperator.delete(key);
    }
}
