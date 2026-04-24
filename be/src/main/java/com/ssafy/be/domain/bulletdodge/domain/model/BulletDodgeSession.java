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
 * [왜 class (record 아님)]
 *   참가자 맵을 mutable container로 들고 있어 atomic 갱신이 핵심.
 *   record로 두면 "내부는 변하는데 형식상 불변"이라는 모순이 생김.
 *
 * [세션 ID]
 *   공통 프레임워크가 roomId+round 등으로 만들어 전달. 이 모듈은 형식 모름.
 *
 * [seed]
 *   FE의 결정론적 탄막 패턴 시드. 같은 세션의 모든 참가자가 동일한 seed 사용.
 */
public class BulletDodgeSession {

    private final String sessionId;
    private final long seed;
    private final Instant startedAt;
    private final ConcurrentMap<Long, BulletDodgeParticipant> participants;

    /**
     * @param initialPlayers userId → nickname. 시작 시점에 모두 alive 상태로 등록.
     */
    public BulletDodgeSession(
            String sessionId,
            long seed,
            Instant startedAt,
            Map<Long, String> initialPlayers
    ) {
        this.sessionId = sessionId;
        this.seed = seed;
        this.startedAt = startedAt;
        this.participants = new ConcurrentHashMap<>(initialPlayers.size());
        initialPlayers.forEach((uid, nick) ->
                this.participants.put(uid, BulletDodgeParticipant.alive(uid, nick)));
    }

    public String sessionId() { return sessionId; }
    public long seed() { return seed; }
    public Instant startedAt() { return startedAt; }

    /** 참가자 컬렉션. 외부 변경 불가. */
    public Collection<BulletDodgeParticipant> participants() {
        return Collections.unmodifiableCollection(participants.values());
    }

    /** userId 순서가 유지되는 사본. 결과 정렬 등에 사용. */
    public Map<Long, BulletDodgeParticipant> participantsSnapshot() {
        return new LinkedHashMap<>(participants);
    }

    public Optional<BulletDodgeParticipant> participant(Long userId) {
        return Optional.ofNullable(participants.get(userId));
    }

    public int totalCount() {
        return participants.size();
    }

    public int aliveCount() {
        return (int) participants.values().stream().filter(BulletDodgeParticipant::isAlive).count();
    }

    /** 모든 참가자가 사망 또는 클리어로 결과가 확정되었는가. */
    public boolean isAllFinished() {
        return participants.values().stream().allMatch(BulletDodgeParticipant::isFinished);
    }

    /**
     * 사망 처리. 이미 결과가 확정된 참가자는 무시(중복 보고 방어).
     *
     * @return 실제로 상태가 바뀌었으면 true (사망/클리어 완료된 상태에서의 재호출은 false)
     */
    public boolean markDead(Long userId, double survivalTimeSec) {
        return atomicFinish(userId, p -> p.markDead(survivalTimeSec));
    }

    /** 클리어 처리. 이미 결과가 확정된 참가자는 무시. */
    public boolean markCleared(Long userId) {
        return atomicFinish(userId, BulletDodgeParticipant::markCleared);
    }

    /**
     * 살아있는 참가자에 대해서만 transition 적용. 이미 결과 확정이면 무시.
     */
    private boolean atomicFinish(
            Long userId,
            java.util.function.UnaryOperator<BulletDodgeParticipant> transition
    ) {
        boolean[] applied = {false};
        participants.computeIfPresent(userId, (k, current) -> {
            if (current.isFinished()) return current;
            applied[0] = true;
            return transition.apply(current);
        });
        return applied[0];
    }
}
