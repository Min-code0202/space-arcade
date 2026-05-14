package com.ssafy.be.domain.spellcasting.service;

import lombok.RequiredArgsConstructor;
import org.springframework.data.redis.core.StringRedisTemplate;
import org.springframework.data.redis.core.ZSetOperations;
import org.springframework.stereotype.Service;

import java.time.Duration;
import java.util.ArrayList;
import java.util.Collection;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.concurrent.TimeUnit;

/**
 * SPELL_CASTING 점수/랭킹 관리 (Redis ZSET 기반).
 *
 * WordMemory의 ScoreService와 동일 패턴 — 키 prefix만 "st:" 로 분리.
 * (공통화 가능하지만 도메인별 격리 유지가 운영 시 디버깅에 유리)
 *
 * 키 스키마:
 *   st:session:{sessionId}:scores   ZSET(userId → score)
 *   st:session:{sessionId}:nicks    HASH(userId → nickname)
 */
@Service
@RequiredArgsConstructor
public class SpellCastingScoreService {

    private final StringRedisTemplate redis;

    private static final Duration SESSION_TTL = Duration.ofMinutes(10);

    private String scoreKey(String sessionId) {
        return "st:session:" + sessionId + ":scores";
    }

    private String nickKey(String sessionId) {
        return "st:session:" + sessionId + ":nicks";
    }

    /**
     * JOIN 시점에 1회 호출. 이미 등록된 사용자에 대한 재호출은 덮어쓰기 (무해).
     */
    public void registerPlayer(String sessionId, String userId, String nickname) {
        String sKey = scoreKey(sessionId);
        String nKey = nickKey(sessionId);
        redis.opsForZSet().add(sKey, userId, 0.0);
        redis.opsForHash().put(nKey, userId, nickname);
        redis.expire(sKey, SESSION_TTL.toSeconds(), TimeUnit.SECONDS);
        redis.expire(nKey, SESSION_TTL.toSeconds(), TimeUnit.SECONDS);
    }

    /**
     * 절대값 업데이트 (ZADD). 메시지 유실에 강함 — 누적값 자체를 덮어쓰므로
     * 한 번 빠진다고 영구 어긋나지 않음.
     */
    public void updateScore(String sessionId, String userId, int score) {
        redis.opsForZSet().add(scoreKey(sessionId), userId, score);
    }

    /**
     * 상위 N등 + 내 row 조회 (개인화 랭킹용).
     *
     * 내가 top N 안에 있으면 myRow=null로 반환 (클라에서 중복 표시 방지).
     * 내가 top 밖이면 myRow에 내 ZSET tuple 채워서 반환.
     */
    public TopAndMyRow getTopAndMyRow(String sessionId, String userId, int topN) {
        String sKey = scoreKey(sessionId);
        ZSetOperations<String, String> zset = redis.opsForZSet();

        Long totalPlayers = zset.zCard(sKey);
        if (totalPlayers == null || totalPlayers == 0) {
            return new TopAndMyRow(List.of(), null, 0, 0);
        }

        Set<ZSetOperations.TypedTuple<String>> topSet =
                zset.reverseRangeWithScores(sKey, 0, topN - 1L);
        List<ZSetOperations.TypedTuple<String>> top =
                topSet == null ? List.of() : new ArrayList<>(topSet);

        Long myRank0 = zset.reverseRank(sKey, userId);
        ZSetOperations.TypedTuple<String> myRow = null;
        if (myRank0 != null && myRank0 >= topN) {
            Set<ZSetOperations.TypedTuple<String>> mySet =
                    zset.reverseRangeWithScores(sKey, myRank0, myRank0);
            if (mySet != null && !mySet.isEmpty()) {
                myRow = mySet.iterator().next();
            }
        }

        int myRank1 = myRank0 == null ? 0 : (int) (myRank0 + 1);
        return new TopAndMyRow(top, myRow, myRank1, totalPlayers.intValue());
    }

    public Map<String, String> getNicknames(String sessionId, Collection<String> userIds) {
        if (userIds.isEmpty()) return Map.of();

        List<String> ordered = new ArrayList<>(userIds);
        List<Object> rawNicks = redis.opsForHash()
                .multiGet(nickKey(sessionId), new ArrayList<>(ordered));

        Map<String, String> result = new LinkedHashMap<>();
        if (rawNicks == null) {
            for (String uid : ordered) result.put(uid, null);
            return result;
        }

        for (int i = 0; i < ordered.size(); i++) {
            Object o = i < rawNicks.size() ? rawNicks.get(i) : null;
            result.put(ordered.get(i), o == null ? null : o.toString());
        }
        return result;
    }

    public Set<ZSetOperations.TypedTuple<String>> getAllRankings(String sessionId) {
        return redis.opsForZSet().reverseRangeWithScores(scoreKey(sessionId), 0, -1);
    }

    public void cleanup(String sessionId) {
        redis.delete(List.of(scoreKey(sessionId), nickKey(sessionId)));
    }

    public record TopAndMyRow(
            List<ZSetOperations.TypedTuple<String>> top,
            ZSetOperations.TypedTuple<String> myRow,
            int myRank,
            int totalPlayers
    ) {}
}
