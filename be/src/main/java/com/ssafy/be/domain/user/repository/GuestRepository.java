package com.ssafy.be.domain.user.repository;

import com.ssafy.be.domain.user.model.Guest;
import com.ssafy.be.domain.user.util.UserRedisKeys;
import com.ssafy.be.global.infra.redis.RedisOperator;
import com.ssafy.be.global.util.JsonConverter;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Repository;

import java.time.Duration;
import java.util.Optional;


@RequiredArgsConstructor
@Repository
public class GuestRepository {
    private static final String NOT_USED = "NOT_USED";
    private final RedisOperator redisOperator;
    private final JsonConverter jsonConverter;

    public Optional<Guest> findById(Long userId) {
        String key = UserRedisKeys.getGuestKey(userId);
        String value = redisOperator.getValue(key);

        return Optional.ofNullable(value)
                .filter(s -> !s.isBlank())
                .map(v -> jsonConverter.fromJson(v, Guest.class));
    }

    public void save(Long userId, Guest guest, Duration duration) {
        String key = UserRedisKeys.getGuestKey(userId);
        redisOperator.setValue(key, jsonConverter.toJson(guest), duration);
    }

    public void saveNickname(String nickname, Duration duration) {
        String key = UserRedisKeys.getGuestNicknameKey(nickname);
        redisOperator.setValue(key, NOT_USED, duration);
    }

    public boolean existsNickname(String nickname) {
        String key = UserRedisKeys.getGuestNicknameKey(nickname);
        return redisOperator.containsKey(key);
    }
}