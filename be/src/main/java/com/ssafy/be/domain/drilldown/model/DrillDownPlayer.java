package com.ssafy.be.domain.drilldown.model;

import java.time.Instant;

/**
 * 한 플레이어의 라운드 상태. Redis에 JSON으로 저장.
 *
 * [필드 의미]
 *   - currentDepth: 가장 최근에 보고된 진행 중 깊이 (PROGRESS 갱신용)
 *   - finalDepth: FINISH 보고 시점의 최종 깊이
 *   - mineralBonusDepth: 광물 보너스 합산
 *   - score: finalDepth + mineralBonusDepth (서버 검증 통과 값)
 *   - finished: FINISH/disconnect로 결과 확정 여부
 *   - disconnected: 중도 이탈 여부 (로깅/관측용)
 *
 * [disconnect 정책]
 *   기존 in-memory 구현과 동일하게 forfeit: finalDepth/bonus/score 모두 0으로 처리.
 *   이미 finished면 그대로 둔다 (이중 처리 방지).
 */
public record DrillDownPlayer(
        Long userId,
        String nickname,
        int currentDepth,
        int finalDepth,
        int mineralBonusDepth,
        int score,
        boolean finished,
        boolean disconnected,
        Instant updatedAt,
        Instant finishedAt
) {

    public static DrillDownPlayer create(Long userId, String nickname, Instant now) {
        return new DrillDownPlayer(
                userId, nickname,
                0, 0, 0, 0,
                false, false,
                now, null
        );
    }

    public DrillDownPlayer updateProgress(int depth, Instant now) {
        if (finished) return this;
        return new DrillDownPlayer(
                userId, nickname,
                Math.max(currentDepth, depth),
                finalDepth, mineralBonusDepth, score,
                false, disconnected,
                now, finishedAt
        );
    }

    public DrillDownPlayer finish(int finalDepth, int mineralBonus, int score, Instant now) {
        return new DrillDownPlayer(
                userId, nickname,
                Math.max(this.currentDepth, finalDepth),
                finalDepth, mineralBonus, score,
                true, disconnected,
                now, now
        );
    }

    public DrillDownPlayer disconnect(Instant now) {
        if (finished) return this;
        return new DrillDownPlayer(
                userId, nickname,
                currentDepth, 0, 0, 0,
                true, true,
                now, now
        );
    }
}
