package com.ssafy.be.domain.bulletdodge.service;

import com.ssafy.be.domain.bulletdodge.constant.BulletDodgeConstants;
import com.ssafy.be.domain.bulletdodge.domain.model.BulletDodgeParticipant;
import com.ssafy.be.domain.bulletdodge.domain.model.BulletDodgeSession;
import com.ssafy.be.domain.bulletdodge.dto.response.GameStartResponse;
import com.ssafy.be.domain.bulletdodge.dto.response.ParticipantUpdateResponse;
import com.ssafy.be.domain.bulletdodge.dto.response.RoundResultResponse;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.messaging.simp.SimpMessagingTemplate;
import org.springframework.stereotype.Service;

import java.time.Instant;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.concurrent.ThreadLocalRandom;

/**
 * BulletDodge 라운드 비즈니스 로직.
 *
 * [라이프사이클]
 *   startGame()  → 세션 생성, seed 분배, GameStartResponse 브로드캐스트
 *   onDeath()    → 사망 처리 + 업데이트 브로드캐스트, 전원 종료면 finishGame
 *   onClear()    → 클리어 처리 + 업데이트 브로드캐스트, 전원 종료면 finishGame
 *   finishGame() → 점수 계산 + RoundResultResponse 브로드캐스트 + 세션 제거
 *
 * [공통 프레임워크와의 결합]
 *   startGame/finishGame은 공통 프레임워크가 호출 (Java 메서드 직접).
 *   onDeath/onClear는 컨트롤러가 STOMP 메시지 수신 시 위임.
 */
@Slf4j
@Service
@RequiredArgsConstructor
public class BulletDodgeService {

    private static final String DEST_PREFIX = "/topic/bulletdodge/";

    private final BulletDodgeSessionManager sessionManager;
    private final SimpMessagingTemplate messagingTemplate;

    // ------------------------------------------------------------
    // 라이프사이클
    // ------------------------------------------------------------

    /**
     * 라운드 시작. 공통 프레임워크가 라운드 진입 시 호출.
     *
     * @return 생성된 세션
     */
    public BulletDodgeSession startGame(String sessionId, Map<Long, String> participants) {
        long seed = ThreadLocalRandom.current().nextLong();
        Instant startedAt = Instant.now();

        BulletDodgeSession session = sessionManager.create(
                new BulletDodgeSession(sessionId, seed, startedAt, participants)
        );

        GameStartResponse payload = new GameStartResponse(
                seed,
                startedAt.toEpochMilli(),
                BulletDodgeConstants.GAME_DURATION_SEC,
                BulletDodgeConstants.PHASE_DURATION_SEC,
                participants.entrySet().stream()
                        .map(e -> new GameStartResponse.ParticipantInfo(e.getKey(), e.getValue()))
                        .toList()
        );

        messagingTemplate.convertAndSend(DEST_PREFIX + sessionId + "/start", payload);
        log.info("BulletDodge 시작 session={} players={} seed={}",
                sessionId, participants.size(), seed);

        return session;
    }

    /**
     * 사망 보고 처리.
     *
     * [검증]
     *   - 세션 없음 → 무시
     *   - 참가자 아님 → 무시
     *   - 이미 결과 확정 → 무시 (중복 보고 방어)
     *   - 서버 경과시간 + 허용 오차 초과 → 클램프
     */
    public void onDeath(String sessionId, Long userId, double survivalTimeSec) {
        sessionManager.find(sessionId).ifPresent(session -> {
            double clamped = clampSurvivalTime(session, survivalTimeSec);
            boolean applied = session.markDead(userId, clamped);
            if (!applied) {
                log.debug("사망 보고 무시(이미 종료) session={} user={}", sessionId, userId);
                return;
            }
            broadcastUpdate(session, userId, clamped, false);
            checkAndFinish(session);
        });
    }

    /**
     * 클리어 보고 처리. 클리어 시간은 항상 60.0으로 고정 (동점 보장).
     */
    public void onClear(String sessionId, Long userId) {
        sessionManager.find(sessionId).ifPresent(session -> {
            boolean applied = session.markCleared(userId);
            if (!applied) {
                log.debug("클리어 보고 무시(이미 종료) session={} user={}", sessionId, userId);
                return;
            }
            broadcastUpdate(session, userId,
                    BulletDodgeConstants.CLEAR_SURVIVAL_TIME_SEC, true);
            checkAndFinish(session);
        });
    }

    /**
     * 라운드 강제 종료 (외부 타임아웃 등). 정상 종료 시엔 checkAndFinish가 호출됨.
     */
    public Map<Long, Integer> finishGame(String sessionId) {
        Optional<BulletDodgeSession> opt = sessionManager.find(sessionId);
        if (opt.isEmpty()) {
            log.warn("finishGame 대상 세션 없음: {}", sessionId);
            return Map.of();
        }
        BulletDodgeSession session = opt.get();

        // 아직 결과 미확정인 사람들은 "0초 사망"으로 강제 처리 (외부 타임아웃 케이스)
        for (BulletDodgeParticipant p : session.participants()) {
            if (p.isAlive()) {
                session.markDead(p.userId(), 0.0);
            }
        }

        List<RoundResultResponse.RankEntry> entries = computeRankings(session);
        RoundResultResponse response = new RoundResultResponse(entries, System.currentTimeMillis());

        messagingTemplate.convertAndSend(DEST_PREFIX + sessionId + "/result", response);
        sessionManager.remove(sessionId);

        log.info("BulletDodge 종료 session={} winner={}",
                sessionId,
                entries.isEmpty() ? "없음"
                        : entries.get(0).nickname() + "(" + entries.get(0).score() + "점)");

        // 공통 프레임워크에 반환할 score 맵
        Map<Long, Integer> scoreMap = new LinkedHashMap<>(entries.size());
        for (RoundResultResponse.RankEntry e : entries) {
            scoreMap.put(e.userId(), e.score());
        }
        return scoreMap;
    }

    // ------------------------------------------------------------
    // 점수 계산 (테스트의 핵심)
    // ------------------------------------------------------------

    /**
     * 스포츠 랭킹 + 점수 산정.
     *
     * 1. 생존시간 내림차순 정렬 (cleared끼리는 모두 60.0으로 동일)
     * 2. 같은 점수면 같은 순위, 다음 순위는 건너뛰기 (1, 1, 3 또는 1, 2, 2, 4)
     * 3. 점수 = 참가자수 - (순위 - 1)
     *
     * 예: 4명 (60c, 60c, 45, 30) → 순위 (1, 1, 3, 4) → 점수 (4, 4, 2, 1)
     */
    public List<RoundResultResponse.RankEntry> computeRankings(BulletDodgeSession session) {
        int total = session.totalCount();
        if (total == 0) return List.of();

        // 정렬: survivalTime 내림차순 (alive 상태가 남아있다면 0으로 처리, 가장 뒤로)
        List<BulletDodgeParticipant> sorted = new ArrayList<>(session.participants());
        sorted.sort(Comparator.comparingDouble(
                (BulletDodgeParticipant p) -> p.survivalTimeSec() == null ? 0.0 : p.survivalTimeSec()
        ).reversed());

        List<RoundResultResponse.RankEntry> entries = new ArrayList<>(total);
        int currentRank = 1;
        int sameScoreCount = 0;
        Double prevTime = null;

        for (int i = 0; i < sorted.size(); i++) {
            BulletDodgeParticipant p = sorted.get(i);
            double t = p.survivalTimeSec() == null ? 0.0 : p.survivalTimeSec();

            if (prevTime != null && Double.compare(prevTime, t) == 0) {
                sameScoreCount++;
                // currentRank 유지
            } else {
                currentRank += sameScoreCount;
                sameScoreCount = 1;
            }

            int score = total - (currentRank - 1);

            entries.add(new RoundResultResponse.RankEntry(
                    p.userId(),
                    p.nickname(),
                    t,
                    currentRank,
                    score,
                    p.cleared()
            ));

            prevTime = t;
        }
        return entries;
    }

    // ------------------------------------------------------------
    // 내부
    // ------------------------------------------------------------

    private void broadcastUpdate(BulletDodgeSession session, Long userId,
                                  double survivalTimeSec, boolean cleared) {
        BulletDodgeParticipant p = session.participant(userId).orElse(null);
        String nickname = p == null ? "?" : p.nickname();

        ParticipantUpdateResponse update = new ParticipantUpdateResponse(
                session.aliveCount(),
                session.totalCount(),
                new ParticipantUpdateResponse.FinishedEvent(
                        userId, nickname, survivalTimeSec, cleared
                )
        );
        messagingTemplate.convertAndSend(
                DEST_PREFIX + session.sessionId() + "/update", update
        );
    }

    private void checkAndFinish(BulletDodgeSession session) {
        if (session.isAllFinished()) {
            finishGame(session.sessionId());
        }
    }

    /**
     * 클라가 신고한 survivalTime을 서버 경과시간 기준으로 검증.
     * 너무 큰 값은 GAME_DURATION_SEC + 허용 오차로 클램프.
     */
    private double clampSurvivalTime(BulletDodgeSession session, double reported) {
        double serverElapsed = (System.currentTimeMillis() - session.startedAt().toEpochMilli()) / 1000.0;
        double allowed = serverElapsed + BulletDodgeConstants.SURVIVAL_TIME_TOLERANCE_SEC;
        double clampedToAllowed = Math.min(reported, allowed);
        return Math.max(0.0, Math.min(clampedToAllowed, BulletDodgeConstants.GAME_DURATION_SEC));
    }
}
