package com.ssafy.be.domain.room.repository;

import com.fasterxml.jackson.core.type.TypeReference;
import com.ssafy.be.domain.room.model.Room;
import com.ssafy.be.domain.room.util.RoomRedisKeys;
import com.ssafy.be.global.infra.redis.RedisOperator;
import com.ssafy.be.global.util.JsonConverter;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Repository;

import java.util.Map;
import java.util.concurrent.TimeUnit;

@RequiredArgsConstructor
@Repository
public class RoomRepository {
    public static final long ROOM_EXPIRATION = 86400000;
    private final RedisOperator redisOperator;
    private final JsonConverter jsonConverter;

    public void save(String roomId, Room room) {
        String key = RoomRedisKeys.getRoomKey(roomId);

        redisOperator.putHashEntries(
                key,
                jsonConverter.convert(room, new TypeReference<Map<String, String>>() {})
        );

        redisOperator.setExpire(
                key,
                ROOM_EXPIRATION,
                TimeUnit.MILLISECONDS
        );
    }
}
