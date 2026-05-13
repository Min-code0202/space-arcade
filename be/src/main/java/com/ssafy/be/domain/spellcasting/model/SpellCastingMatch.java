package com.ssafy.be.domain.spellcasting.model;

import lombok.Builder;

/**
 * SpellCasting 라운드의 match-level 상태. Redis에 저장되어 모든 BE가 공유.
 * 이전 SpellCastingHandler.sessions ConcurrentMap(in-memory)을 대체.
 *
 * - seed: 모든 클라이언트 동일 seed로 같은 시퀀스
 * - scheduledStartAt: GameService 단일 소스 카운트다운 시작 시각
 * - finalized: 멱등 종료 플래그
 */
@Builder
public record SpellCastingMatch(
        String roomId,
        long seed,
        long scheduledStartAt,
        boolean finalized
) {
    public static SpellCastingMatch create(String roomId, long seed, long scheduledStartAt) {
        return SpellCastingMatch.builder()
                .roomId(roomId)
                .seed(seed)
                .scheduledStartAt(scheduledStartAt)
                .finalized(false)
                .build();
    }

    public SpellCastingMatch markFinalized() {
        return SpellCastingMatch.builder()
                .roomId(roomId)
                .seed(seed)
                .scheduledStartAt(scheduledStartAt)
                .finalized(true)
                .build();
    }
}
