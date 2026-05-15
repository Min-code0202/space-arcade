package com.ssafy.be.domain.room.service;

import com.ssafy.be.global.infra.redis.RedisOperator;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.stereotype.Component;

import java.util.List;
import java.util.Set;
import java.util.function.Function;

/**
 * 방 폭파 시 해당 roomId 와 관련된 모든 Redis 키 일괄 삭제.
 *
 * 각 미니게임이 자체 finalize 시 cleanupRedis를 호출하지만, race condition으로 finalize가
 * clearRoom 이후 실행되어 (예: total-scores를 다시 쓰는 increaseTotalScore) 잔재 발생.
 * 이 서비스는 KEYS 패턴 스캔으로 전체 키를 한 번에 삭제하는 안전망.
 *
 * 새 미니게임 추가 시 GAME_KEY_PATTERNS에 prefix 등록 필요.
 */
@Slf4j
@Component
@RequiredArgsConstructor
public class RoomGameDataCleaner {

    private final RedisOperator redisOperator;

    /**
     * 방 관련 모든 키 삭제. 호출 안전:
     *  - room:{roomId} + room:{roomId}:* (모든 room 자체 key 포함 — participant, total-scores, metrics, games, mz-typing, drawing, bubble-boom, mirror-typing 등)
     *  - 게임별 namespace key (carrotraid:room:{roomId}:*, froghop:room:{roomId}:*, blossomslash:match:{roomId}, ... 등)
     */
    public void cleanupAll(String roomId) {
        if (roomId == null || roomId.isBlank()) return;

        int totalDeleted = 0;
        for (Function<String, String> patternFn : KEY_PATTERNS) {
            String pattern = patternFn.apply(roomId);
            totalDeleted += deleteByPattern(pattern);
        }

        // room:{roomId} 자체 (suffix 없음, 패턴 매치 안 됨)
        if (redisOperator.containsKey("room:" + roomId)) {
            redisOperator.delete("room:" + roomId);
            totalDeleted++;
        }

        log.debug("RoomGameDataCleaner: roomId={} 키 {}개 삭제", roomId, totalDeleted);
    }

    private int deleteByPattern(String pattern) {
        Set<String> keys = redisOperator.getKeys(pattern);
        if (keys == null || keys.isEmpty()) return 0;
        keys.forEach(redisOperator::delete);
        return keys.size();
    }

    /**
     * 방 데이터 + 모든 미니게임 데이터 key 패턴.
     * - Pattern A (game:room:{roomId}:*): BulletDodge, CarrotRaid, DashDash, ElementClash, FrogHop, InTheHexagon, SpellCasting
     * - Pattern B (game:type:{roomId}*): BlossomSlash, DrillDown, PlagueApothecary, RaFall
     * - Pattern C (room:{roomId}:*): BubbleBoom, Drawing, MirrorTyping, MzTyping + 룸 자체 데이터 (participant/total-scores/metrics 등)
     */
    private static final List<Function<String, String>> KEY_PATTERNS = List.of(
            // Pattern A
            roomId -> "bulletdodge:room:" + roomId + ":*",
            roomId -> "carrotraid:room:" + roomId + ":*",
            roomId -> "dashdash:room:" + roomId + ":*",
            roomId -> "elementclash:room:" + roomId + ":*",
            roomId -> "froghop:room:" + roomId + ":*",
            roomId -> "inthehexagon:room:" + roomId + ":*",
            roomId -> "spellcasting:room:" + roomId + ":*",

            // Pattern B
            roomId -> "blossomslash:match:" + roomId,
            roomId -> "blossomslash:player:" + roomId + ":*",
            roomId -> "drilldown:match:" + roomId,
            roomId -> "drilldown:player:" + roomId + ":*",
            roomId -> "plagueapothecary:match:" + roomId,
            roomId -> "plagueapothecary:player:" + roomId + ":*",
            roomId -> "rafall:match:" + roomId,
            roomId -> "rafall:player:" + roomId + ":*",

            // Pattern C — room:{roomId}:* 한 번에 (room 자체 data + Pattern C 게임 모두 포함)
            // total-scores, participant:*, participant-order, games, join-count, unique-users, max-concurrent,
            // bubble-boom*, drawing*, mirror-typing*, mz-typing* 등 모두 포함됨.
            roomId -> "room:" + roomId + ":*"
    );
}
