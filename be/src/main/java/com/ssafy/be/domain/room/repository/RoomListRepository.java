package com.ssafy.be.domain.room.repository;

import com.ssafy.be.domain.room.util.RoomRedisKeys;
import com.ssafy.be.global.infra.redis.RedisOperator;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Repository;

import java.util.List;

@RequiredArgsConstructor
@Repository
public class RoomListRepository {
    private final RedisOperator redisOperator;

    public void save(String roomId) {
        String key = RoomRedisKeys.getRoomListKey();
        redisOperator.listRightPush(key, roomId);
    }

    public List<String> findAll() {
        String key = RoomRedisKeys.getRoomListKey();
        return redisOperator.listRange(key, 0, -1);
    }

    public void delete(String roomId) {
        String key = RoomRedisKeys.getRoomListKey();
        redisOperator.listRemove(key, roomId);
    }
}
