package com.ssafy.be.domain.room.repository;

import com.fasterxml.jackson.core.type.TypeReference;
import com.ssafy.be.domain.room.model.Room;
import com.ssafy.be.domain.room.model.type.RoomStatus;
import com.ssafy.be.domain.room.util.RoomRedisKeys;
import com.ssafy.be.global.infra.redis.RedisOperator;
import com.ssafy.be.global.util.JsonConverter;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Repository;

import java.time.LocalDateTime;
import java.util.Map;
import java.util.Optional;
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

    public Optional<Room> findById(String roomId) {
        String key = RoomRedisKeys.getRoomKey(roomId);

        return Optional.ofNullable(redisOperator.getHashEntries(key))
                .filter(map -> !map.isEmpty())
                .map(map -> jsonConverter.convert(map, Room.class));
    }

    public void updateParticipantCount(String roomId, int participantCount) {
        updateFieldValue(roomId, "participantCount", String.valueOf(participantCount));
    }

    public void updateStatus(String roomId, RoomStatus status) {
        updateFieldValue(roomId, "status", status.name());
    }

    public void updateStartedAt(String roomId, LocalDateTime startedAt) {
        updateFieldValue(roomId, "startedAt", startedAt.toString());
    }

    public void updateCurrentGameIndex(String roomId, int currentGameIndex) {
        updateFieldValue(roomId, "currentGameIndex",  String.valueOf(currentGameIndex));
    }

    public void updateGameCount(String roomId, int gameCount) {
        updateFieldValue(roomId, "gameCount", String.valueOf(gameCount));
    }

    public void updateHostId(String roomId, Long hostId) {
        updateFieldValue(roomId, "hostId", String.valueOf(hostId));
    }

    public void delete(String roomId) {
        String key = RoomRedisKeys.getRoomKey(roomId);
        redisOperator.delete(key);
    }

    private void updateFieldValue(String roomId, String field, String value) {
        String key = RoomRedisKeys.getRoomKey(roomId);
        redisOperator.putHashEntry(key, field, value);
    }
}
