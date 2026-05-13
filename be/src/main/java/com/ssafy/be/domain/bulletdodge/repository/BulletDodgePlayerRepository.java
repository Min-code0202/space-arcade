package com.ssafy.be.domain.bulletdodge.repository;

import com.ssafy.be.domain.bulletdodge.model.BulletDodgePlayer;
import com.ssafy.be.domain.bulletdodge.util.BulletDodgeRedisKeys;
import com.ssafy.be.global.infra.redis.RedisOperator;
import com.ssafy.be.global.util.JsonConverter;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Repository;

import java.time.Duration;
import java.util.Comparator;
import java.util.List;
import java.util.Optional;
import java.util.Set;

@RequiredArgsConstructor
@Repository
public class BulletDodgePlayerRepository {
    private static final Duration EXPIRATION = Duration.ofHours(1);

    private final RedisOperator redisOperator;
    private final JsonConverter jsonConverter;

    public Optional<BulletDodgePlayer> findByRoomIdAndUserId(String roomId, Long userId) {
        String key = BulletDodgeRedisKeys.getPlayerKey(roomId, userId);
        String value = redisOperator.getValue(key);
        return Optional.ofNullable(value)
                .filter(saved -> !saved.isBlank())
                .map(saved -> jsonConverter.fromJson(saved, BulletDodgePlayer.class));
    }

    public List<BulletDodgePlayer> findAllByRoomId(String roomId) {
        Set<String> keys = redisOperator.getKeys(BulletDodgeRedisKeys.getPlayerKeyPattern(roomId));
        if (keys == null || keys.isEmpty()) return List.of();
        return keys.stream()
                .map(redisOperator::getValue)
                .filter(v -> v != null && !v.isBlank())
                .map(v -> jsonConverter.fromJson(v, BulletDodgePlayer.class))
                .sorted(Comparator.comparing(BulletDodgePlayer::userId))
                .toList();
    }

    public void save(String roomId, BulletDodgePlayer player) {
        redisOperator.setValue(
                BulletDodgeRedisKeys.getPlayerKey(roomId, player.userId()),
                jsonConverter.toJson(player),
                EXPIRATION
        );
    }

    public void deleteAll(String roomId) {
        Set<String> keys = redisOperator.getKeys(BulletDodgeRedisKeys.getPlayerKeyPattern(roomId));
        if (keys == null) return;
        for (String key : keys) {
            redisOperator.delete(key);
        }
    }

    /** 결과 확정된 플레이어 수. cross-server isAllFinished 판정용. */
    public int finishedCount(String roomId) {
        return (int) findAllByRoomId(roomId).stream()
                .filter(BulletDodgePlayer::finished)
                .count();
    }

    /** 어떤 BE에서 보든 동일 — Redis 기준 모든 등록된 player 중 finished인지. */
    public boolean isAllFinished(String roomId, int expectedParticipantCount) {
        List<BulletDodgePlayer> all = findAllByRoomId(roomId);
        if (all.size() < expectedParticipantCount) return false;
        return all.stream().allMatch(BulletDodgePlayer::finished);
    }
}
