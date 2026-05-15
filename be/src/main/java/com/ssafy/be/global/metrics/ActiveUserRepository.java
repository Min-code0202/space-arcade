package com.ssafy.be.global.metrics;

import com.ssafy.be.global.infra.redis.RedisOperator;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Repository;

import java.time.Duration;
import java.util.concurrent.TimeUnit;

/**
 * "사이트 활성 사용자" 추적용 Redis ZSET.
 *
 * - 멤버: userId (string)
 * - score: 마지막 활동 시각 (epoch ms)
 *
 * 모든 인증된 HTTP 요청마다 touch(userId)가 호출되어 사용자의 lastSeenAt을 갱신.
 * 게이지 측정 시 ACTIVE_WINDOW_MS 안에 score가 있는 멤버만 카운트해 sliding window 효과.
 *
 * Redis ZSET 단일 키라 cluster-wide 정확 (멀티 pod 환경에서도 1 source of truth).
 * userId로 dedup되므로 멀티탭/멀티 device도 자연스럽게 1로 카운트.
 *
 * [측정 정의]
 *   "닉네임을 입력해 JWT를 받은 후 사이트의 어떤 기능이든 (로비/룸 목록/대기실/게임) HTTP 요청을
 *    한 번이라도 보낸 사용자, 최근 ACTIVE_WINDOW_MS 이내".
 *
 * [한계]
 *   - 페이지를 열어두고 가만히 있는 사용자(HTTP 요청 안 보내는 idle)는 window 만료 후 빠짐.
 *     실제 화면을 보고 있어도 카운트 안 됨. polling/heartbeat 없는 한 한계.
 *   - WS만 쓰고 HTTP 요청 안 보내는 시점(예: 게임 진행 중 HTTP 호출 없으면)은 빠질 수 있음.
 *     실용상 게임 진입/종료 등에서 HTTP API를 호출하므로 5분 window면 보통 cover됨.
 */
@RequiredArgsConstructor
@Repository
public class ActiveUserRepository {

    /** sliding window 길이 — 이 시간 안에 마지막 활동이 있던 user만 active로 카운트. */
    public static final long ACTIVE_WINDOW_MS = Duration.ofMinutes(5).toMillis();

    /** ZSET 키 자체의 TTL — window의 2배. 빈 키가 영구 잔류 안 하게. */
    private static final long KEY_TTL_SECONDS = Duration.ofMinutes(10).toSeconds();

    private static final String KEY = "metrics:site_active_users";

    private final RedisOperator redisOperator;

    /** 사용자 활동 기록 — 매 인증 HTTP 요청마다 호출. score 갱신으로 sliding window 연장. */
    public void touch(Long userId) {
        long now = System.currentTimeMillis();
        redisOperator.zAdd(KEY, now, userId.toString());
        redisOperator.setExpire(KEY, KEY_TTL_SECONDS, TimeUnit.SECONDS);
    }

    /**
     * 현재 active user 수 — 최근 ACTIVE_WINDOW_MS 이내 활동.
     * 만료된 entry는 lazy cleanup (next read에서 score 범위로 제거).
     */
    public long activeCount() {
        long now = System.currentTimeMillis();
        long cutoff = now - ACTIVE_WINDOW_MS;
        // 만료된 score 정리 — 다음 카운트 정확도 보장 + ZSET 크기 제어.
        redisOperator.zRemoveRangeByScore(KEY, 0, (double) (cutoff - 1));
        return redisOperator.zCount(KEY, (double) cutoff, Double.POSITIVE_INFINITY);
    }
}
