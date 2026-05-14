package com.ssafy.be.domain.spellcasting.dto.outbound;

import java.util.List;

/**
 * 개인화된 라이브 랭킹 스냅샷 (S → 개인, 500ms 틱).
 *
 * [구조]
 *   - `top`: 항상 상위 N등(현재 4명). 자기 자신 포함 가능 — `isMe`로 표시.
 *   - `myRow`: 자기가 top에 없을 때만 채워짐(myRank > top.size()). 클라가 ⋮ divider 후 별도 표시.
 *
 * [엣지 케이스]
 *   - 참가자 0명이면 top=[], myRow=null.
 *   - 자기가 top 안에 있으면 myRow=null (중복 방지).
 */
public record LeaderboardSnapshot(
        List<RankEntry> top,
        RankEntry myRow,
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
