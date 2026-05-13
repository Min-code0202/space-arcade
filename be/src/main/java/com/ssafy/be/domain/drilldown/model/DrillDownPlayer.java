package com.ssafy.be.domain.drilldown.model;

import java.time.Instant;

/**
 * 한 플레이어의 라운드 상태. Redis에 JSON으로 저장.
 *
 * [필드 의미]
 *   - currentDepth: 가장 최근에 보고된 진행 중 깊이 (PROGRESS 갱신용 + 라이브 랭킹 기준)
 *   - finalDepth: FINISH 보고 시점의 최종 깊이 = 최종 점수
 *   - finished: FINISH/disconnect로 결과 확정 여부
 *   - disconnected: 중도 이탈 여부 (로깅/관측용)
 *
 * [점수 정책]
 *   광물 보너스 기능 제거 — score = finalDepth만 사용. 단순화.
 *
 * [disconnect 정책]
 *   forfeit: finalDepth=0으로 처리. 이미 finished면 그대로 둔다.
 */
public record DrillDownPlayer(
        Long userId,
        String nickname,
        int currentDepth,
        int finalDepth,
        boolean finished,
        boolean disconnected,
        Instant updatedAt,
        Instant finishedAt
) {

    public static DrillDownPlayer create(Long userId, String nickname, Instant now) {
        return new DrillDownPlayer(
                userId, nickname,
                0, 0,
                false, false,
                now, null
        );
    }

    public DrillDownPlayer updateProgress(int depth, Instant now) {
        if (finished) return this;
        return new DrillDownPlayer(
                userId, nickname,
                Math.max(currentDepth, depth),
                finalDepth,
                false, disconnected,
                now, finishedAt
        );
    }

    public DrillDownPlayer finish(int finalDepth, Instant now) {
        return new DrillDownPlayer(
                userId, nickname,
                Math.max(this.currentDepth, finalDepth),
                finalDepth,
                true, disconnected,
                now, now
        );
    }

    public DrillDownPlayer disconnect(Instant now) {
        if (finished) return this;
        return new DrillDownPlayer(
                userId, nickname,
                currentDepth, 0,
                true, true,
                now, now
        );
    }

    /** 라이브 랭킹/최종 정렬용 점수 — 진행 중엔 currentDepth, 종료 후엔 finalDepth. */
    public int score() {
        return finished ? finalDepth : currentDepth;
    }
}
