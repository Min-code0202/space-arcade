package com.ssafy.be.domain.room.repository;

import com.fasterxml.jackson.core.type.TypeReference;
import com.ssafy.be.domain.room.util.RoomRedisKeys;
import com.ssafy.be.global.infra.redis.RedisOperator;
import com.ssafy.be.global.util.JsonConverter;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Repository;

import java.util.List;
import java.util.Optional;
import java.util.concurrent.TimeUnit;

@RequiredArgsConstructor
@Repository
public class RoomGamesRepository {
    public static final long ROOM_GAMES_EXPIRATION = 86400000;
    private final RedisOperator redisOperator;
    private final JsonConverter jsonConverter;

    public void save(String roomId, List<Long> gameIds) {
        String key = RoomRedisKeys.getRoomGamesKey(roomId);

        redisOperator.listRightPushAll(
                key,
                jsonConverter.convert(gameIds, new TypeReference<List<String>>() {})
        );

        redisOperator.setExpire(
                key,
                ROOM_GAMES_EXPIRATION,
                TimeUnit.MILLISECONDS
        );
    }

    public List<Long> findAll(String roomId) {
        String key = RoomRedisKeys.getRoomGamesKey(roomId);

        return jsonConverter.convert(
                redisOperator.listRange(key, 0, -1),
                new TypeReference<List<Long>>(){}
        );
    }

    public Optional<Long> findByIndex(String roomId, int index) {
        String key = RoomRedisKeys.getRoomGamesKey(roomId);

        return Optional.ofNullable(redisOperator.listRange(key, index, index))
                .filter(list -> !list.isEmpty())
                .map(list -> Long.parseLong(list.get(0)));
    }

    public void delete(String roomId) {
        String key = RoomRedisKeys.getRoomGamesKey(roomId);
        redisOperator.delete(key);
    }
}
