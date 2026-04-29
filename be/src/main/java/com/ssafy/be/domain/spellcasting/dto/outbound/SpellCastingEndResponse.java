package com.ssafy.be.domain.spellcasting.dto.outbound;

import java.util.List;

/**
 * SPELL_CASTING_END envelope payload (S → C, BROADCAST).
 *
 * 라운드 종료 시 1회. 점수는 RoomTotalScoreRepository에 누적되어 다음 게임/최종 랭킹에 반영.
 */
public record SpellCastingEndResponse(
        List<RankEntry> rankings,
        long endedAt
) {
    public record RankEntry(
            String userId,
            String nickname,
            int score,
            int rank,
            String detail
    ) {}
}
