package com.ssafy.be.domain.drilldown.dto.response;

import lombok.Builder;

import java.util.List;

/**
 * DRILL_DOWN_RANKING_UPDATE payload — PRIVATE per-user.
 *
 * 라이브 랭킹: top3 (모두 공유) + 본인이 top3 밖이면 본인 row 추가.
 * 정렬 기준은 currentDepth(진행 중) 또는 finalDepth(종료). 광물 보너스는 점수에 영향 없음.
 *
 * dedup: 직전 broadcast snapshot과 동일하면 skip — 정적 상태 0 메시지.
 */
@Builder
public record DrillDownRankingUpdateResponse(
        List<Entry> rankings
) {
    @Builder
    public record Entry(
            String nickname,
            int rank,
            int depth
    ) {
        public static Entry of(String nickname, int rank, int depth) {
            return new Entry(nickname, rank, depth);
        }
    }
}
