package com.ssafy.be.domain.spellcasting.service;

import com.ssafy.be.domain.spellcasting.dto.outbound.LeaderboardSnapshot;
import com.ssafy.be.domain.spellcasting.util.SpellCastingRedisKeys;
import com.ssafy.be.global.infra.redis.RedisOperator;
import com.ssafy.be.global.websocket.dto.RoomPublishTask;
import com.ssafy.be.global.websocket.publisher.RoomPublisher;
import com.ssafy.be.global.websocket.publisher.type.DestType;
import com.ssafy.be.global.websocket.publisher.type.RoomEventType;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Component;

import java.time.Duration;
import java.util.Set;
import java.util.UUID;
import java.util.concurrent.TimeUnit;

/**
 * SPELL_CASTING 실시간 랭킹 브로드캐스터 — Redis 기반(cross-server 안전).
 *
 * [이관 배경]
 *   이전 in-memory ConcurrentHashMap 구현은 단일 인스턴스 환경에서만 동작.
 *   멀티 인스턴스에서 start()가 BE-A에서, onJoin이 BE-B에서 호출되면
 *   BE-B의 broadcaster에는 세션이 없어 addParticipant가 no-op이 되고 →
 *   어느 BE도 LEADERBOARD를 push하지 않아 클라가 실시간 랭킹을 못 받음.
 *   Match 상태가 Redis로 이관된 흐름(4597f35)과 일관성 유지를 위해 broadcaster도 이관.
 *
 * [Redis 스키마]
 *   spellcasting:active_sessions          (Set) — 모든 활성 roomId
 *   spellcasting:room:{roomId}:participants (Set) — 해당 세션에 JOIN한 userId
 *   spellcasting:room:{roomId}:tick_lock    (String SETNX EX) — tick 중복 방지 lock
 *
 * [멀티 인스턴스 중복 push 방지]
 *   매 tick(500ms)마다 각 BE는 세션별로 setIfAbsent로 tick_lock 획득 시도.
 *   lock TTL을 tick 간격보다 짧게(400ms) 둬서 lock holder가 죽어도 다음 tick에
 *   다른 BE가 인계. 한 tick에 한 BE만 push → 정확히 1회 전달.
 */
@Slf4j
@Component
@RequiredArgsConstructor
public class SpellCastingLeaderboardBroadcaster {

    /**
     * 항상 보여줄 상위 N등 수. 자기가 top 밖이면 별도 myRow 추가 (총 N+1행).
     * 5로 통일 — 다른 게임(매화일섬/드릴다운)과 일관성 유지 ("top5 + 본인" UX).
     */
    private static final int TOP_N = 5;
    /** tick lock TTL — tick interval(500ms)보다 짧게 두어 holder 사망 시 다음 tick에 인계. */
    private static final Duration TICK_LOCK_TTL = Duration.ofMillis(400);
    /** active_sessions / participants Set의 TTL — terminate 누락 시 자연 정리. */
    private static final long SESSION_KEY_TTL_HOURS = 1L;

    private final SpellCastingScoreService scoreService;
    private final SpellCastingLeaderboardAssembler assembler;
    private final RoomPublisher roomPublisher;
    private final RedisOperator redisOperator;

    /** 이 BE 인스턴스 식별자. lock 소유자 식별/디버깅용 — 비교 검증은 안 함(SETNX TTL로 충분). */
    private final String instanceId = UUID.randomUUID().toString();

    public void registerSession(String sessionId) {
        String key = SpellCastingRedisKeys.getActiveSessionsKey();
        redisOperator.setAdd(key, sessionId);
        redisOperator.setExpire(key, SESSION_KEY_TTL_HOURS, TimeUnit.HOURS);
        log.info("SpellCasting Leaderboard 세션 등록: {}", sessionId);
    }

    public void addParticipant(String sessionId, String userId) {
        String key = SpellCastingRedisKeys.getParticipantsKey(sessionId);
        redisOperator.setAdd(key, userId);
        redisOperator.setExpire(key, SESSION_KEY_TTL_HOURS, TimeUnit.HOURS);
    }

    public void unregisterSession(String sessionId) {
        redisOperator.setRemove(SpellCastingRedisKeys.getActiveSessionsKey(), sessionId);
        redisOperator.delete(SpellCastingRedisKeys.getParticipantsKey(sessionId));
        log.info("SpellCasting Leaderboard 세션 해제: {}", sessionId);
    }

    /**
     * 게임 종료 직전 — 마지막 점수 변동을 ranking으로 강제 push.
     * 1.5초 scheduler tick과 terminate 사이 gap에 발생한 변동이 누락되지 않도록 보장.
     * unregisterSession 직전에 부르면 효과적. tick_lock 무시 (강제 push).
     */
    @SuppressWarnings("unchecked")
    public void broadcastSessionOnce(String sessionId) {
        Set<String> participants =
                redisOperator.setMembers(SpellCastingRedisKeys.getParticipantsKey(sessionId));
        if (participants == null || participants.isEmpty()) return;

        for (String userIdStr : participants) {
            try {
                var raw = scoreService.getTopAndMyRow(sessionId, userIdStr, TOP_N);
                LeaderboardSnapshot snapshot = assembler.assemble(sessionId, userIdStr, raw);

                Long userId = Long.parseLong(userIdStr);
                roomPublisher.publish(RoomPublishTask.of(
                        DestType.PRIVATE,
                        RoomEventType.SPELL_CASTING_LEADERBOARD,
                        sessionId,
                        userId,
                        snapshot
                ));
            } catch (Exception e) {
                log.warn("Final SpellCasting Leaderboard push 실패 session={} user={}",
                        sessionId, userIdStr, e);
            }
        }
    }

    /**
     * disconnect 시점에 참가자 제거. 등록된 참가자 0명이면 true 반환 (handler가 즉시 end 트리거).
     */
    public boolean removeParticipantAndCheckEmpty(String sessionId, String userId) {
        String key = SpellCastingRedisKeys.getParticipantsKey(sessionId);
        redisOperator.setRemove(key, userId);
        return redisOperator.setSize(key) == 0;
    }

    @SuppressWarnings("unchecked")
    // 1500ms 주기 — 모든 미니게임 통일 (100명 매치 부하 통일 정책)
    @Scheduled(fixedRate = 1500)
    public void broadcastTick() {
        Set<String> activeSessions = redisOperator.setMembers(SpellCastingRedisKeys.getActiveSessionsKey());
        if (activeSessions == null || activeSessions.isEmpty()) return;

        long start = System.currentTimeMillis();
        int totalPushed = 0;

        for (String sessionId : activeSessions) {
            // 멀티 인스턴스 중복 push 방지 — 이 tick에 이 세션을 push할 BE를 1대로 제한.
            boolean owned = redisOperator.setIfAbsent(
                    SpellCastingRedisKeys.getTickLockKey(sessionId),
                    instanceId,
                    TICK_LOCK_TTL
            );
            if (!owned) continue;

            Set<String> participants =
                    redisOperator.setMembers(SpellCastingRedisKeys.getParticipantsKey(sessionId));
            if (participants == null || participants.isEmpty()) continue;

            for (String userIdStr : participants) {
                try {
                    var raw = scoreService.getTopAndMyRow(sessionId, userIdStr, TOP_N);
                    LeaderboardSnapshot snapshot = assembler.assemble(sessionId, userIdStr, raw);

                    Long userId = Long.parseLong(userIdStr);
                    roomPublisher.publish(RoomPublishTask.of(
                            DestType.PRIVATE,
                            RoomEventType.SPELL_CASTING_LEADERBOARD,
                            sessionId,
                            userId,
                            snapshot
                    ));
                    totalPushed++;
                } catch (Exception e) {
                    log.warn("SpellCasting Leaderboard push 실패 session={} user={}",
                            sessionId, userIdStr, e);
                }
            }
        }

        long elapsed = System.currentTimeMillis() - start;
        if (elapsed > 300) {
            log.warn("SpellCasting Leaderboard 틱 처리 지연: {}ms, {} pushes", elapsed, totalPushed);
        }
    }
}
