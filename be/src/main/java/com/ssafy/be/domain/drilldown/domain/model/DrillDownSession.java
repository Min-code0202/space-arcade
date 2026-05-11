package com.ssafy.be.domain.drilldown.domain.model;

import java.time.Instant;
import java.util.Collection;
import java.util.Collections;
import java.util.LinkedHashMap;
import java.util.Map;
import java.util.Optional;
import java.util.concurrent.ConcurrentHashMap;
import java.util.concurrent.ConcurrentMap;

/**
 * 한 라운드의 드릴 다운 게임 세션. 메모리 전용.
 *
 * [등록 정책]
 *   라운드 시작 시점엔 빈 참가자 맵. PROGRESS / FINISH 메시지가 들어올 때 미등록 userId면 동적 등록.
 *   결과 보고 없는 사용자는 종료 시 0m로 일괄 처리됨.
 *
 * [완료 판정]
 *   expectedParticipantCount(시작 시 Room.participantCount() 캡처)와 비교해
 *   보고된 사용자가 모두 FINISH면 isAllFinished() = true.
 *
 * BulletDodgeSession의 구조를 그대로 따랐고, 필드 의미만 (생존시간) → (최종 깊이)로 치환.
 */
public class DrillDownSession {

    private final String sessionId;
    private final long seed;
    private final Instant startedAt;
    private final int expectedParticipantCount;
    private final ConcurrentMap<Long, DrillDownParticipant> participants;

    public DrillDownSession(
            String sessionId,
            long seed,
            Instant startedAt,
            int expectedParticipantCount
    ) {
        this.sessionId = sessionId;
        this.seed = seed;
        this.startedAt = startedAt;
        this.expectedParticipantCount = expectedParticipantCount;
        this.participants = new ConcurrentHashMap<>(expectedParticipantCount);
    }

    public String sessionId() { return sessionId; }
    public long seed() { return seed; }
    public Instant startedAt() { return startedAt; }
    public int expectedParticipantCount() { return expectedParticipantCount; }

    public Collection<DrillDownParticipant> participants() {
        return Collections.unmodifiableCollection(participants.values());
    }

    public Map<Long, DrillDownParticipant> participantsSnapshot() {
        return new LinkedHashMap<>(participants);
    }

    public Optional<DrillDownParticipant> participant(Long userId) {
        return Optional.ofNullable(participants.get(userId));
    }

    public int reportedCount() {
        return participants.size();
    }

    public int finishedCount() {
        return (int) participants.values().stream()
                .filter(DrillDownParticipant::isFinished)
                .count();
    }

    /**
     * expectedParticipantCount 만큼이 모두 결과 확정되었는가.
     * - 보고된 모두가 finished
     * - 보고된 수 >= expectedParticipantCount
     */
    public boolean isAllFinished() {
        if (participants.size() < expectedParticipantCount) return false;
        return participants.values().stream().allMatch(DrillDownParticipant::isFinished);
    }

    /**
     * PROGRESS 보고. 미등록 사용자면 alive로 추가 후 깊이 갱신.
     * 종료 후 보고는 무시.
     */
    public void recordProgress(Long userId, String nickname, int depth) {
        participants.compute(userId, (k, current) -> {
            if (current == null) {
                return DrillDownParticipant.alive(userId, nickname).withProgress(depth);
            }
            return current.withProgress(depth);
        });
    }

    /**
     * 최종 결과 보고. 미등록 사용자면 새로 추가하며 즉시 finished.
     *
     * @return 실제로 상태가 변경/추가됐으면 true. 이미 결과 확정된 사용자의 재보고는 false.
     */
    public boolean markFinished(Long userId, String nickname, int finalDepth, int mineralBonusDepth, int score) {
        boolean[] applied = {false};
        participants.compute(userId, (k, current) -> {
            if (current == null) {
                applied[0] = true;
                return new DrillDownParticipant(
                        userId, nickname,
                        finalDepth, finalDepth, mineralBonusDepth, score
                );
            }
            if (current.isFinished()) return current;
            applied[0] = true;
            return current.markFinished(finalDepth, mineralBonusDepth, score);
        });
        return applied[0];
    }
}
