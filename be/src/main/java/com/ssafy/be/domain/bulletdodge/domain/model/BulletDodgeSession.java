package com.ssafy.be.domain.bulletdodge.domain.model;

import java.time.Instant;
import java.util.Collection;
import java.util.Collections;
import java.util.LinkedHashMap;
import java.util.Map;
import java.util.Optional;
import java.util.concurrent.ConcurrentHashMap;
import java.util.concurrent.ConcurrentMap;

/**
 * 한 라운드의 게임 세션. 메모리에서만 관리됨.
 *
 * [참가자 등록 정책]
 *   라운드 시작 시점엔 빈 참가자 맵으로 시작. 이후 사망/클리어 메시지가 들어올 때
 *   해당 userId가 등록되어 있지 않으면 그 자리에서 동적으로 추가한다.
 *
 *   이렇게 하는 이유:
 *   - Room.participantCount()는 알지만 userId/nickname 목록은 별도 조회가 필요함
 *   - 어차피 결과를 보고하지 않은 사용자는 종료 시 0초 사망으로 일괄 처리됨
 *   - 보고된 사용자만 정확한 결과 기록
 *
 * [완료 판정]
 *   `expectedParticipantCount`(시작 시 Room.participantCount() 캡처)와 비교하여
 *   보고된 사용자가 모두 결과 확정이면 isAllFinished() = true.
 */
public class BulletDodgeSession {

    private final String sessionId;
    private final long seed;
    private final Instant startedAt;
    private final int expectedParticipantCount;
    private final ConcurrentMap<Long, BulletDodgeParticipant> participants;

    public BulletDodgeSession(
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

    public Collection<BulletDodgeParticipant> participants() {
        return Collections.unmodifiableCollection(participants.values());
    }

    public Map<Long, BulletDodgeParticipant> participantsSnapshot() {
        return new LinkedHashMap<>(participants);
    }

    public Optional<BulletDodgeParticipant> participant(Long userId) {
        return Optional.ofNullable(participants.get(userId));
    }

    /** 이미 결과 보고된(또는 미보고 alive로 등록된) 참가자 수. */
    public int reportedCount() {
        return participants.size();
    }

    /** 결과 확정된 참가자 수. */
    public int finishedCount() {
        return (int) participants.values().stream()
                .filter(BulletDodgeParticipant::isFinished)
                .count();
    }

    /**
     * 시작 시 캡처한 expectedParticipantCount 만큼이 모두 결과 확정되었는가.
     * - 보고된 모두가 finished
     * - 그리고 보고된 수 >= expectedParticipantCount
     */
    public boolean isAllFinished() {
        if (participants.size() < expectedParticipantCount) return false;
        return participants.values().stream().allMatch(BulletDodgeParticipant::isFinished);
    }

    /**
     * 사망 처리. 미등록 사용자면 새 참가자로 추가하며 즉시 사망 상태로 기록.
     *
     * @return 실제로 상태가 변경/추가됐으면 true. 이미 결과 확정된 사용자의 재보고는 false.
     */
    public boolean markDead(Long userId, String nickname, double survivalTimeSec) {
        boolean[] applied = {false};
        participants.compute(userId, (k, current) -> {
            if (current == null) {
                applied[0] = true;
                return new BulletDodgeParticipant(userId, nickname, survivalTimeSec, false);
            }
            if (current.isFinished()) return current;
            applied[0] = true;
            return current.markDead(survivalTimeSec);
        });
        return applied[0];
    }

    /**
     * 클리어 처리. 미등록 사용자면 새 참가자로 추가하며 즉시 클리어 상태로 기록.
     */
    public boolean markCleared(Long userId, String nickname) {
        boolean[] applied = {false};
        participants.compute(userId, (k, current) -> {
            if (current == null) {
                applied[0] = true;
                return BulletDodgeParticipant.alive(userId, nickname).markCleared();
            }
            if (current.isFinished()) return current;
            applied[0] = true;
            return current.markCleared();
        });
        return applied[0];
    }
}
