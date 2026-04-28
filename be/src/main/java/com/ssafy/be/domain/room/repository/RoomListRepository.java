package com.ssafy.be.domain.room.repository;

import com.ssafy.be.domain.room.util.RoomRedisKeys;
import com.ssafy.be.global.infra.redis.RedisOperator;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Repository;

import java.util.Set;

@RequiredArgsConstructor
@Repository
public class RoomListRepository {
    private final RedisOperator redisOperator;

    public void save(String roomId) {
        String key = RoomRedisKeys.getRoomListKey();
        redisOperator.setAdd(key, roomId);
    }

    public Set<String> findAll() {
        String key = RoomRedisKeys.getRoomListKey();
        return redisOperator.setMembers(key);
    }

    public void delete(String roomId) {
        String key = RoomRedisKeys.getRoomListKey();
        redisOperator.setRemove(key, roomId);
    }
}
