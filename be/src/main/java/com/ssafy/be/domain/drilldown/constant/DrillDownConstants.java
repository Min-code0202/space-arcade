package com.ssafy.be.domain.drilldown.constant;

/**
 * 드릴 다운 게임 규칙 상수.
 *
 * [FE 정합성]
 *   fe/src/games/DRILL_DOWN/core/constants.ts 와 반드시 동일해야 한다.
 *   FE 변경 시 양쪽 같이 갱신.
 */
public final class DrillDownConstants {

    private DrillDownConstants() {}

    /** 게임 전체 시간(초). 이 시간이 끝나면 자동 종료. FE constants.ts와 동일하게 45초. */
    public static final int GAME_DURATION_SEC = 45;

    /**
     * FE IntroOverlay 노출 시간(초).
     * scheduledStartAt 도달 후 게임 본 진행 시작 전 사용자에게 안내 화면을 보여주는 시간.
     * BE 강제 종료 스케줄에 더해, FE PLAYING 60초 + IntroOverlay 5초 = 총 65초.
     */
    public static final int FE_INTRO_OVERLAY_SEC = 5;

    /**
     * 합리적으로 도달 가능한 최대 깊이. 치트 방지용 sanity cap.
     * 60초에 10블록/초 = 600블록이 매우 빠른 페이스 — 안전 마진 두고 2000으로 설정.
     */
    public static final int MAX_REASONABLE_DEPTH = 2000;
}
