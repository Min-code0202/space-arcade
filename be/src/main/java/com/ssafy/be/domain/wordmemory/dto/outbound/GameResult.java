package com.ssafy.be.domain.wordmemory.dto.outbound;

import java.util.List;

/**
 * 게임 종료 결과 (서버 → 방 전체).
 *
 * STOMP 목적지: /topic/game/word-memory/{sessionId}/result
 *
 * 최종 제출 검증이 끝난 후 발행. 공동 순위 자동 처리됨.
 * (FE README 예시: 1등 12개, 2등 11개, 3등 9개, 3등 9개, 5등 6개)
 */
public record GameResult(
        List<PlayerResult> rankings,   // 순위 오름차순 정렬
        long endedAt
) {
    public record PlayerResult(
            String userId,
            String nickname,
            int score,
            int rank,                    // 공동 순위 반영
            String detail                // "22개 단어 정답"
    ) {}
}