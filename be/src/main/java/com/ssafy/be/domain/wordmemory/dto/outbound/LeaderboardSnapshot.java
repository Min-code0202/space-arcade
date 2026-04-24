package com.ssafy.be.domain.wordmemory.dto.outbound;

import java.util.List;

/**
 * 개인화된 랭킹 스냅샷 (서버 → 개인).
 *
 * STOMP 목적지: /user/queue/game/word-memory/leaderboard
 *
 * [왜 개인화?]
 *   100명 방에서 전체 랭킹을 매 틱 뿌리면 100 × 100 = 10,000줄/틱.
 *   각자에게 필요한 건 "자기 주변" 뿐이라 개인 채널로 5~6줄만 보냄.
 *   트래픽 20배 절약.
 *
 * [구성]
 *   - leader        : 1등 (고정 표시용, 독주자 긴장감 연출)
 *   - neighbors     : 내 앞뒤 플레이어 (나 포함)
 *   - myRank        : 내 현재 순위 (1-base)
 *   - totalPlayers  : 전체 참가자 수 (N위/총N명 표시)
 *   - serverTime    : 서버 전송 시각 (클라 보간/싱크 체크용)
 *
 * [엣지 케이스]
 *   - 내가 1등이면 leader == neighbors[0]. 클라에서 중복 제거 처리
 *   - 내가 혼자라면 leader == me, neighbors = [me]
 */
public record LeaderboardSnapshot(
        RankEntry leader,
        List<RankEntry> neighbors,   // 정렬된 상태로 전송 (상위→하위)
        int myRank,
        int totalPlayers,
        long serverTime
) {
    public record RankEntry(
            String userId,
            String nickname,
            int score,
            int rank,                 // 공동 순위 반영 (같은 점수 같은 순위)
            boolean isMe              // 클라 하이라이트용
    ) {}
}