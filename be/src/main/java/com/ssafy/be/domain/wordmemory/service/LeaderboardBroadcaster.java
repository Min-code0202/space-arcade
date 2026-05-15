package com.ssafy.be.domain.wordmemory.service;

import com.ssafy.be.domain.wordmemory.dto.outbound.LeaderboardSnapshot;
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
 * 실시간 랭킹 브로드캐스터.
 *
 * [왜 500ms 틱인가]
 *   - 이벤트 드리븐(맞출 때마다 push)은 100명 방에서 초당 수천 메시지 발생 → 망함
 *   - 500ms 스냅샷은 체감 실시간 + 서버 부담 양립
 *
 * [활성 세션 관리]
 *   - 게임 시작 시 registerSession(), 종료 시 unregisterSession()
 *   - 참가자는 JOIN 메시지 시점에 동적으로 추가됨 (addParticipant)
 *   - 세션 없으면 tick이 아무것도 안 함 → 오버헤드 0
 *
 * [공통 envelope 패턴]
 *   RoomPublisher를 통해 PRIVATE 채널(/user/{userId}/queue/private)로
 *   `WORD_MEMORY_LEADERBOARD` envelope을 push.
 */
@Slf4j
@Component
@RequiredArgsConstructor
public class LeaderboardBroadcaster {

    private static final int NEIGHBOR_RANGE = 2;  // 내 위/아래 2명 (5줄)

    private final WordMemoryScoreService scoreService;
    private final LeaderboardAssembler assembler;
    private final RoomPublisher roomPublisher;

    /** 등록 후 이 시간 지나도 unregister 안 되면 stale로 간주하고 정리. */
    private static final Duration SESSION_STALE_THRESHOLD = Duration.ofMinutes(15);

    /**
     * 활성 세션 레지스트리.
     *   Key: sessionId (= roomId)
     *   Value: 참가자 + 등록 시각
     *
     * 참가자 set은 동적으로 자라남 — JOIN 메시지마다 addParticipant() 호출.
     */
    private final ConcurrentHashMap<String, SessionEntry> activeSessions = new ConcurrentHashMap<>();

    /**
     * 빈 참가자 set으로 세션 등록. 이후 addParticipant로 점차 채워짐.
     */
    public void registerSession(String sessionId) {
        Set<String> safe = ConcurrentHashMap.newKeySet();
        activeSessions.put(sessionId, new SessionEntry(safe, Instant.now()));
        log.info("Leaderboard 세션 등록: {}", sessionId);
    }

    /** JOIN 시점에 호출 — 등록된 사용자만 매 틱 랭킹 push 받음. */
    public void addParticipant(String sessionId, String userId) {
        SessionEntry entry = activeSessions.get(sessionId);
        if (entry != null) {
            entry.participants().add(userId);
        }
    }

    public void unregisterSession(String sessionId) {
        activeSessions.remove(sessionId);
        log.info("Leaderboard 세션 해제: {}", sessionId);
    }

    /**
     * 게임 종료 직전 — 마지막 점수 변동을 ranking으로 강제 push.
     * 1.5초 scheduler tick과 terminate 사이 gap에 발생한 변동이 누락되지 않도록 보장.
     * unregisterSession 호출 직전에 부르면 효과적.
     */
    @SuppressWarnings("unchecked")
    public void broadcastSessionOnce(String sessionId) {
        SessionEntry session = activeSessions.get(sessionId);
        if (session == null) return;

        for (String userIdStr : session.participants()) {
            try {
                var raw = scoreService.getNeighborhood(sessionId, userIdStr, NEIGHBOR_RANGE);
                LeaderboardSnapshot snapshot = assembler.assemble(sessionId, userIdStr, raw);

                Long userId = Long.parseLong(userIdStr);
                roomPublisher.publish(RoomPublishTask.of(
                        DestType.PRIVATE,
                        RoomEventType.WORD_MEMORY_LEADERBOARD,
                        sessionId,
                        userId,
                        snapshot
                ));
            } catch (Exception e) {
                log.warn("Final leaderboard push 실패 session={} user={}", sessionId, userIdStr, e);
            }
        }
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

    /**
     * 1500ms마다 모든 활성 세션의 각 플레이어에게 개인화된 랭킹 push.
     * (모든 미니게임 통일 — 100명 매치 부하 통일 정책)
     */
    @SuppressWarnings("unchecked") // RoomPublishTask.of()가 raw type 반환 (framework)
    @Scheduled(fixedRate = 1500)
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

            // stale 세션 자동 정리 (unregister 누락 대비)
            if (Duration.between(session.registeredAt(), now).compareTo(SESSION_STALE_THRESHOLD) > 0) {
                log.warn("Leaderboard stale 세션 자동 해제: {}", sessionId);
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
                            RoomEventType.WORD_MEMORY_LEADERBOARD,
                            sessionId,
                            userId,
                            snapshot
                    ));
                    totalPushed++;
                } catch (Exception e) {
                    log.warn("Leaderboard push 실패 session={} user={}", sessionId, userIdStr, e);
                }
            }
        }

        long elapsed = System.currentTimeMillis() - start;
        if (elapsed > 300) {
            log.warn("Leaderboard 틱 처리 지연: {}ms, {} pushes", elapsed, totalPushed);
        }
    }

    /**
     * 활성 세션 엔트리.
     */
    private record SessionEntry(Set<String> participants, Instant registeredAt) {}
}
