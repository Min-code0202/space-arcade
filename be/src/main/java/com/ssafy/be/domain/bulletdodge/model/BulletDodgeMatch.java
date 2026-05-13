package com.ssafy.be.domain.bulletdodge.model;

import lombok.Builder;

import java.time.Instant;

/**
 * BulletDodge 한 라운드의 match-level 상태. Redis Hash로 저장되어 모든 BE 인스턴스가 공유.
 * 이전 BulletDodgeSession(in-memory)을 대체 — cross-server 환경에서 같은 방의 사망/클리어
 * 이벤트가 어느 BE에서 발생해도 모든 BE가 같은 상태를 보게 됨.
 *
 * - seed: 게임 결정론용 (모든 클라이언트 동일 seed로 같은 패턴)
 * - expectedParticipantCount: start() 시점 캡처. isAllFinished 판정 기준.
 * - finalized: 멱등 종료 — 중복 terminate 방지.
 */
@Builder
public record BulletDodgeMatch(
        String roomId,
        long seed,
        Instant startedAt,
        int expectedParticipantCount,
        boolean finalized,
        Instant finalizedAt
) {
    public static BulletDodgeMatch create(String roomId, long seed, Instant startedAt, int expectedParticipantCount) {
        return BulletDodgeMatch.builder()
                .roomId(roomId)
                .seed(seed)
                .startedAt(startedAt)
                .expectedParticipantCount(expectedParticipantCount)
                .finalized(false)
                .build();
    }

    public BulletDodgeMatch markFinalized(Instant at) {
        return BulletDodgeMatch.builder()
                .roomId(roomId)
                .seed(seed)
                .startedAt(startedAt)
                .expectedParticipantCount(expectedParticipantCount)
                .finalized(true)
                .finalizedAt(at)
                .build();
    }
}
