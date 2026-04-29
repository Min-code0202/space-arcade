package com.ssafy.be.domain.wordmemory.service;

import lombok.RequiredArgsConstructor;
import org.springframework.data.redis.core.StringRedisTemplate;
import org.springframework.data.redis.core.ZSetOperations;
import org.springframework.stereotype.Service;

import java.time.Duration;
import java.util.*;
import java.util.concurrent.TimeUnit;

/**
 * 단어 외우기 게임의 점수/랭킹 관리.
 *
 * [왜 Redis Sorted Set인가]
 *   - ZADD: O(log N) 점수 갱신
 *   - ZREVRANGE: O(log N + M) 상위 M명 조회
 *   - ZREVRANK: O(log N) 특정 유저의 순위 조회
 *   - 공동 순위는 score 동일 여부로 계산 (Redis는 동점 시 lexicographic로 내부 정렬)
 *
 * [키 설계]
 *   wm:session:{sessionId}:scores   → ZSET(userId → score)
 *   wm:session:{sessionId}:nicks    → HASH(userId → nickname)  // 랭킹 표시용
 *
 *   닉네임을 같이 쓰는 이유: ZSET에서 userId만 꺼내서 매번 DB에서 닉네임 조회하면
 *   틱마다 100회 DB 히트 → HASH mget 한 번으로 끝냄.
 */
@Service
@RequiredArgsConstructor
public class WordMemoryScoreService {

    private final StringRedisTemplate redis;

    // 세션 TTL: 게임 최대 시간 + 여유분. 정상 종료 시 명시적 삭제.
    private static final Duration SESSION_TTL = Duration.ofMinutes(10);

    // ------------------------------------------------------------
    // 키 생성
    // ------------------------------------------------------------
    private String scoreKey(String sessionId) {
        return "wm:session:" + sessionId + ":scores";
    }

    private String nickKey(String sessionId) {
        return "wm:session:" + sessionId + ":nicks";
    }

    // ------------------------------------------------------------
    // 세션 초기화 (게임 시작 시 1회 호출)
    // ------------------------------------------------------------
    public void initSession(String sessionId, Map<String, String> userIdToNickname) {
        String sKey = scoreKey(sessionId);
        String nKey = nickKey(sessionId);

        // 모든 참가자 점수 0으로 초기화 → ZSET에 멤버 미리 등록
        //   왜? 게임 내내 한 단어도 못 맞힌 플레이어도 랭킹에 보여야 함
        Map<String, Double> initScores = new HashMap<>();
        userIdToNickname.keySet().forEach(uid -> initScores.put(uid, 0.0));

        // Pipeline으로 한 번에 처리 (왕복 횟수 최소화)
        redis.executePipelined((org.springframework.data.redis.core.RedisCallback<Object>) conn -> {
            byte[] sKeyBytes = sKey.getBytes();
            byte[] nKeyBytes = nKey.getBytes();

            initScores.forEach((uid, score) ->
                    conn.zSetCommands().zAdd(sKeyBytes, score, uid.getBytes()));
            userIdToNickname.forEach((uid, nick) ->
                    conn.hashCommands().hSet(nKeyBytes, uid.getBytes(), nick.getBytes()));

            conn.keyCommands().expire(sKeyBytes, SESSION_TTL.toSeconds());
            conn.keyCommands().expire(nKeyBytes, SESSION_TTL.toSeconds());
            return null;
        });
    }

    // ------------------------------------------------------------
    // 단일 사용자 등록 (JOIN 메시지 시 호출 — 동적 등록 패턴)
    // ------------------------------------------------------------
    /**
     * 한 사용자를 ZSET(0점) + HASH(닉네임)에 등록.
     * 처음 게임 진입 시점에 1회 호출. 이미 등록된 사용자에 대한 재호출은 무해 (덮어쓰기).
     */
    public void registerPlayer(String sessionId, String userId, String nickname) {
        String sKey = scoreKey(sessionId);
        String nKey = nickKey(sessionId);
        redis.opsForZSet().add(sKey, userId, 0.0);
        redis.opsForHash().put(nKey, userId, nickname);
        redis.expire(sKey, SESSION_TTL.toSeconds(), TimeUnit.SECONDS);
        redis.expire(nKey, SESSION_TTL.toSeconds(), TimeUnit.SECONDS);
    }

    // ------------------------------------------------------------
    // 점수 업데이트 (진행도 수신 시)
    // ------------------------------------------------------------
    /**
     * 점수 업데이트.
     * ZADD는 기존 값을 덮어쓰므로 "절대값" 업데이트에 적합.
     *
     * [왜 증가량(ZINCRBY)이 아니라 절대값(ZADD)인가]
     *   - 진행도 메시지는 throttle되고 네트워크에서 드롭될 수 있음
     *   - "현재 총 점수 N"을 보내고 덮어쓰는 게 유실 복구에 강함
     *   - 반대로 증가량(+1) 방식은 메시지 하나 유실 시 영원히 어긋남
     */
    public void updateScore(String sessionId, String userId, int score) {
        redis.opsForZSet().add(scoreKey(sessionId), userId, score);
    }

    // ------------------------------------------------------------
    // 개인화된 랭킹 조회 (500ms 틱마다 호출)
    // ------------------------------------------------------------
    /**
     * 내 앞뒤 N명의 랭킹 데이터를 조회한다.
     *
     * @param sessionId     세션 ID
     * @param userId        조회 요청 유저
     * @param neighborRange 앞뒤 몇 명까지 (예: 2면 위 2명 + 나 + 아래 2명 = 5줄)
     * @return 정렬된 랭킹 데이터 (1등 고정 + 내 주변)
     */
    public NeighborhoodRanking getNeighborhood(String sessionId, String userId, int neighborRange) {
        String sKey = scoreKey(sessionId);
        ZSetOperations<String, String> zset = redis.opsForZSet();

        Long totalPlayers = zset.zCard(sKey);
        if (totalPlayers == null || totalPlayers == 0) {
            return NeighborhoodRanking.empty();
        }

        // 내 랭크 (0-base, 내림차순)
        Long myRank0 = zset.reverseRank(sKey, userId);
        if (myRank0 == null) {
            // 참가자 아닌데 요청 온 경우 (방어적)
            return NeighborhoodRanking.empty();
        }

        // 앞뒤 범위 계산 (clamp)
        long startRank = Math.max(0, myRank0 - neighborRange);
        long endRank = Math.min(totalPlayers - 1, myRank0 + neighborRange);

        // 내 주변 조회
        Set<ZSetOperations.TypedTuple<String>> neighbors =
                zset.reverseRangeWithScores(sKey, startRank, endRank);

        // 1등 조회 (이미 startRank==0 이면 중복이라 skip)
        ZSetOperations.TypedTuple<String> leader = null;
        if (startRank > 0) {
            Set<ZSetOperations.TypedTuple<String>> topSet =
                    zset.reverseRangeWithScores(sKey, 0, 0);
            if (topSet != null && !topSet.isEmpty()) {
                leader = topSet.iterator().next();
            }
        }

        return new NeighborhoodRanking(
                leader,
                neighbors == null ? List.of() : new ArrayList<>(neighbors),
                (int) (myRank0 + 1),   // 1-base로 변환
                totalPlayers.intValue(),
                startRank               // 이웃 목록의 첫 번째 0-base 랭크 (공동순위 계산용)
        );
    }

    // ------------------------------------------------------------
    // 닉네임 일괄 조회 (랭킹 조립 시 사용)
    // ------------------------------------------------------------
    public Map<String, String> getNicknames(String sessionId, Collection<String> userIds) {
        if (userIds.isEmpty()) return Map.of();

        List<String> ordered = new ArrayList<>(userIds);
        // multiGet은 HASH 자체가 없을 때 null을 돌려줄 수 있음 → 방어적으로 체크
        List<Object> rawNicks = redis.opsForHash()
                .multiGet(nickKey(sessionId), new ArrayList<>(ordered));

        Map<String, String> result = new LinkedHashMap<>();
        if (rawNicks == null) {
            // 세션이 만료됐거나 키가 사라진 경우: 모두 null로 채움
            for (String uid : ordered) result.put(uid, null);
            return result;
        }

        for (int i = 0; i < ordered.size(); i++) {
            Object o = i < rawNicks.size() ? rawNicks.get(i) : null;
            result.put(ordered.get(i), o == null ? null : o.toString());
        }
        return result;
    }

    // ------------------------------------------------------------
    // 전체 최종 랭킹 조회 (게임 종료 시)
    // ------------------------------------------------------------
    public Set<ZSetOperations.TypedTuple<String>> getAllRankings(String sessionId) {
        return redis.opsForZSet().reverseRangeWithScores(scoreKey(sessionId), 0, -1);
    }

    // ------------------------------------------------------------
    // 세션 정리
    // ------------------------------------------------------------
    public void cleanup(String sessionId) {
        redis.delete(List.of(scoreKey(sessionId), nickKey(sessionId)));
    }

    /**
     * 랭킹 조회 결과를 담는 DTO.
     * RankEntry 조립은 별도 assembler에서 (닉네임 조인 + 공동순위 계산)
     */
    public record NeighborhoodRanking(
            ZSetOperations.TypedTuple<String> leader,  // null if leader is me
            List<ZSetOperations.TypedTuple<String>> neighbors,
            int myRank,
            int totalPlayers,
            long startRank0Based
    ) {
        public static NeighborhoodRanking empty() {
            return new NeighborhoodRanking(null, List.of(), 0, 0, 0);
        }
    }
}