package com.ssafy.be.domain.wordmemory.service;

import com.ssafy.be.domain.wordmemory.dto.outbound.LeaderboardSnapshot;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.messaging.simp.SimpMessagingTemplate;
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
 *   - 단어 외우기는 카트라이더 아님. 250ms까진 과함.
 *
 * [활성 세션 관리]
 *   - 게임 시작 시 registerSession(), 종료 시 unregisterSession()
 *   - 세션 없으면 tick이 아무것도 안 함 → 오버헤드 0
 *
 * [@Scheduled 주의]
 *   - Spring 기본은 싱글스레드. 세션 많아지면 TaskScheduler 풀 설정 필요.
 *   - 100명 × 10개 방 = 1000명 처리를 500ms 안에 끝내야 함.
 *     → 실측 후 fixedRate 조정 or 병렬 처리 (활성 세션을 워커 풀에 분배)
 */
@Slf4j
@Component
@RequiredArgsConstructor
public class LeaderboardBroadcaster {

    private static final int NEIGHBOR_RANGE = 2;  // 내 위/아래 2명 (5줄)
    private static final String USER_DEST = "/queue/game/word-memory/leaderboard";

    private final WordMemoryScoreService scoreService;
    private final LeaderboardAssembler assembler;
    private final SimpMessagingTemplate messagingTemplate;

    /** 등록 후 이 시간 지나도 unregister 안 되면 stale로 간주하고 정리. */
    private static final Duration SESSION_STALE_THRESHOLD = Duration.ofMinutes(15);

    /**
     * 활성 세션 레지스트리.
     *   Key: sessionId
     *   Value: 참가자 + 등록 시각
     *
     * 등록 시각을 함께 들고 있는 이유:
     *   게임 중 예외로 unregisterSession이 누락되면 entry가 영구 잔존하며
     *   500ms 틱마다 Redis를 쓸모없이 폴링함 → 주기적으로 stale 정리.
     */
    private final ConcurrentHashMap<String, SessionEntry> activeSessions = new ConcurrentHashMap<>();

    public void registerSession(String sessionId, Set<String> participantIds) {
        Set<String> safe = ConcurrentHashMap.newKeySet(participantIds.size());
        safe.addAll(participantIds);
        activeSessions.put(sessionId, new SessionEntry(safe, Instant.now()));
        log.info("Leaderboard 세션 등록: {} ({}명)", sessionId, participantIds.size());
    }

    public void unregisterSession(String sessionId) {
        activeSessions.remove(sessionId);
        log.info("Leaderboard 세션 해제: {}", sessionId);
    }

    /**
     * 500ms마다 모든 활성 세션의 각 플레이어에게 개인화된 랭킹 push.
     *
     * [성능 주의]
     *   - 플레이어 수 N × 세션 수 M 만큼 Redis 왕복 발생
     *   - N=100, M=10이면 1000 요청/500ms = 2000 req/s
     *   - Redis가 잘 버티지만, 문제 생기면:
     *     1) batch 조회 (ZSET 한 번 전체 조회 후 메모리에서 이웃 추출)
     *     2) 틱 간격 늘리기 (1초)
     *     3) 세션을 여러 스케줄러로 분산
     */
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

            // stale 세션 자동 정리 (unregister 누락 대비)
            if (Duration.between(session.registeredAt(), now).compareTo(SESSION_STALE_THRESHOLD) > 0) {
                log.warn("Leaderboard stale 세션 자동 해제: {}", sessionId);
                it.remove();
                continue;
            }

            for (String userId : session.participants()) {
                try {
                    var raw = scoreService.getNeighborhood(sessionId, userId, NEIGHBOR_RANGE);
                    LeaderboardSnapshot snapshot = assembler.assemble(sessionId, userId, raw);

                    // /user/{userId}/queue/... 로 개인 채널 push
                    messagingTemplate.convertAndSendToUser(userId, USER_DEST, snapshot);
                    totalPushed++;
                } catch (Exception e) {
                    // 한 플레이어 실패가 전체 틱을 죽이면 안 됨
                    log.warn("Leaderboard push 실패 session={} user={}", sessionId, userId, e);
                }
            }
        }

        long elapsed = System.currentTimeMillis() - start;
        if (elapsed > 300) {
            // 틱 간격(500ms)의 60% 넘으면 경고
            log.warn("Leaderboard 틱 처리 지연: {}ms, {} pushes", elapsed, totalPushed);
        }
    }

    /**
     * 활성 세션 엔트리.
     *   participants: 이 세션의 유저 ID 집합
     *   registeredAt: 등록 시각 - stale 판정용
     */
    private record SessionEntry(Set<String> participants, Instant registeredAt) {}
}