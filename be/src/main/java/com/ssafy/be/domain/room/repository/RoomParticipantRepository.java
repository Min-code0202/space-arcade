package com.ssafy.be.domain.room.repository;

import com.fasterxml.jackson.core.type.TypeReference;
import com.ssafy.be.domain.room.model.Participant;
import com.ssafy.be.domain.room.util.RoomRedisKeys;
import com.ssafy.be.global.infra.redis.RedisOperator;
import com.ssafy.be.global.util.JsonConverter;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Repository;

import java.util.Map;
import java.util.concurrent.TimeUnit;

@RequiredArgsConstructor
@Repository
public class RoomParticipantRepository {
    public static final long ROOM_PARTICIPANT_EXPIRATION = 86400000;
    private final RedisOperator redisOperator;
    private final JsonConverter jsonConverter;

    public void save(String roomId, Long userId, Participant participant) {
        String key = RoomRedisKeys.getRoomParticipantKey(roomId, userId);

        redisOperator.putHashEntries(
                key,
                jsonConverter.convert(participant, new TypeReference<Map<String, String>>() {})
        );

        redisOperator.setExpire(
                key,
                ROOM_PARTICIPANT_EXPIRATION,
                TimeUnit.MILLISECONDS
        );
    }

    public boolean existsBy(String roomId, Long userId) {
        String key = RoomRedisKeys.getRoomParticipantKey(roomId, userId);
        return redisOperator.containsKey(key);
    }
}
