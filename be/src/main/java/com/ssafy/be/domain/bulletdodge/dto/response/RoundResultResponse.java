package com.ssafy.be.domain.bulletdodge.dto.response;

import java.util.List;

/**
 * 라운드 결과 (서버 → 방).
 *
 * STOMP 목적지: /topic/bulletdodge/{sessionId}/result
 *
 * [발행 시점]
 *   - 전원 결과 확정 (사망 + 클리어 합계 = 총 인원)
 *   - 또는 외부 타임아웃 (공통 프레임워크가 finishGame 강제 호출)
 *
 * [순위 규칙]
 *   - 생존시간 내림차순
 *   - 스포츠 랭킹 (공동 N등 k명 → 다음은 N+k등)
 *   - 점수 = 참가자수 - (순위 - 1)
 *   - 60초 클리어 다수는 모두 공동 1등 만점
 */
public record RoundResultResponse(
        List<RankEntry> rankings,    // 순위 오름차순 (1등부터)
        long endedAt
) {
    public record RankEntry(
            Long userId,
            String nickname,
            double survivalTimeSec,
            int rank,                 // 공동 순위 반영
            int score,                // 참가자수 - (순위 - 1)
            boolean cleared           // 60초 클리어 여부
    ) {}
}
