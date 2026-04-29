package com.ssafy.be.domain.spellcasting.dto.outbound;

import java.util.List;

/**
 * 개인화된 라이브 랭킹 스냅샷 (S → 개인, 500ms 틱).
 *
 * WORD_MEMORY와 동일 구조 — 1등 + 내 주변 N명만 보내 트래픽 절약.
 *
 * [엣지 케이스]
 *   - 내가 1등이면 leader == neighbors[0]. 클라에서 중복 제거.
 *   - 혼자라면 leader == me, neighbors = [me].
 */
public record LeaderboardSnapshot(
        RankEntry leader,
        List<RankEntry> neighbors,
        int myRank,
        int totalPlayers,
        long serverTime
) {
    public record RankEntry(
            String userId,
            String nickname,
            int score,
            int rank,
            boolean isMe
    ) {}
}
