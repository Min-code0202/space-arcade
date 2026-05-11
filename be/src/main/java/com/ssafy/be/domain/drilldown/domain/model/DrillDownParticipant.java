package com.ssafy.be.domain.drilldown.domain.model;

/**
 * 한 플레이어의 라운드 상태.
 *
 * [왜 record / 불변]
 *   결과 보고는 라운드당 정확히 1회 발생. 불변으로 두고 ConcurrentMap.compute()로 atomic 교체.
 *
 * [필드 의미]
 *   - currentDepth: 가장 최근에 보고된 진행 중 깊이. PROGRESS 메시지로 갱신.
 *   - finalDepth: FINISH 시점에 클라가 보고한 최종 깊이. null이면 아직 미종료.
 *   - mineralBonusDepth: 광물 보너스 합산.
 *   - score: finalDepth + mineralBonusDepth (클라가 계산해 보고, 서버 검증).
 *
 * [동점 판정]
 *   score의 int 완전 일치로 동점 처리. 동점 시 rank가 같고 다음 rank는 인원수만큼 건너뜀(1224).
 */
public record DrillDownParticipant(
        Long userId,
        String nickname,
        int currentDepth,        // 진행 중 최신 깊이 (PROGRESS 갱신용)
        Integer finalDepth,      // null = 아직 미종료
        int mineralBonusDepth,
        int score
) {

    /** 라운드 시작 시점의 상태. */
    public static DrillDownParticipant alive(Long userId, String nickname) {
        return new DrillDownParticipant(userId, nickname, 0, null, 0, 0);
    }

    /** 결과가 확정된 상태인가. */
    public boolean isFinished() {
        return finalDepth != null;
    }

    /** PROGRESS로 현재 깊이 갱신. 종료 후엔 갱신 무시. */
    public DrillDownParticipant withProgress(int depth) {
        if (isFinished()) return this;
        return new DrillDownParticipant(
                userId, nickname,
                Math.max(currentDepth, depth),
                null, mineralBonusDepth, score
        );
    }

    /** 최종 결과 보고. */
    public DrillDownParticipant markFinished(int finalDepth, int mineralBonusDepth, int score) {
        return new DrillDownParticipant(
                userId, nickname,
                Math.max(this.currentDepth, finalDepth),
                finalDepth, mineralBonusDepth, score
        );
    }
}
