package com.ssafy.be.domain.spellcasting.service;

import com.ssafy.be.domain.spellcasting.dto.outbound.LeaderboardSnapshot;
import com.ssafy.be.global.websocket.dto.RoomPublishTask;
import com.ssafy.be.global.websocket.publisher.RoomPublisher;
import com.ssafy.be.global.websocket.publisher.type.DestType;
import com.ssafy.be.global.websocket.publisher.type.RoomEventType;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Component;

import java.time.Duration;
import java.time.Instant;
import java.util.Iterator;
import java.util.Map;
import java.util.Set;
import java.util.concurrent.ConcurrentHashMap;

/**
 * SPELL_CASTING 실시간 랭킹 브로드캐스터.
 *
 * 500ms 틱마다 활성 세션의 모든 참가자에게 PRIVATE 채널로 개인화 랭킹 push.
 * WordMemory의 LeaderboardBroadcaster와 동일 패턴 — 게임 도메인만 분리.
 */
@Slf4j
@Component
@RequiredArgsConstructor
public class SpellCastingLeaderboardBroadcaster {

    private static final int NEIGHBOR_RANGE = 2;

    private final SpellCastingScoreService scoreService;
    private final SpellCastingLeaderboardAssembler assembler;
    private final RoomPublisher roomPublisher;

    private static final Duration SESSION_STALE_THRESHOLD = Duration.ofMinutes(15);

    private final ConcurrentHashMap<String, SessionEntry> activeSessions = new ConcurrentHashMap<>();

    public void registerSession(String sessionId) {
        Set<String> safe = ConcurrentHashMap.newKeySet();
        activeSessions.put(sessionId, new SessionEntry(safe, Instant.now()));
        log.info("SpellCasting Leaderboard 세션 등록: {}", sessionId);
    }

    public void addParticipant(String sessionId, String userId) {
        SessionEntry entry = activeSessions.get(sessionId);
        if (entry != null) {
            entry.participants().add(userId);
        }
    }

    public void unregisterSession(String sessionId) {
        activeSessions.remove(sessionId);
        log.info("SpellCasting Leaderboard 세션 해제: {}", sessionId);
    }

    /**
     * disconnect 시점에 참가자 제거. 등록된 참가자 0명이면 true 반환 (handler가 즉시 end 트리거).
     */
    public boolean removeParticipantAndCheckEmpty(String sessionId, String userId) {
        SessionEntry entry = activeSessions.get(sessionId);
        if (entry == null) return false;
        entry.participants().remove(userId);
        return entry.participants().isEmpty();
    }

    @SuppressWarnings("unchecked")
    @Scheduled(fixedRate = 500)
    public void broadcastTick() {
        if (activeSessions.isEmpty()) return;

        long start = System.currentTimeMillis();
        int totalPushed = 0;
        Instant now = Instant.now();

        Iterator<Map.Entry<String, SessionEntry>> it = activeSessions.entrySet().iterator();
        while (it.hasNext()) {
            Map.Entry<String, SessionEntry> entry = it.next();
            String sessionId = entry.getKey();
            SessionEntry session = entry.getValue();

            if (Duration.between(session.registeredAt(), now).compareTo(SESSION_STALE_THRESHOLD) > 0) {
                log.warn("SpellCasting Leaderboard stale 세션 자동 해제: {}", sessionId);
                it.remove();
                continue;
            }

            for (String userIdStr : session.participants()) {
                try {
                    var raw = scoreService.getNeighborhood(sessionId, userIdStr, NEIGHBOR_RANGE);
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
                    log.warn("SpellCasting Leaderboard push 실패 session={} user={}", sessionId, userIdStr, e);
                }
            }
        }

        long elapsed = System.currentTimeMillis() - start;
        if (elapsed > 300) {
            log.warn("SpellCasting Leaderboard 틱 처리 지연: {}ms, {} pushes", elapsed, totalPushed);
        }
    }

    private record SessionEntry(Set<String> participants, Instant registeredAt) {}
}
