package com.ssafy.be.domain.bulletdodge.constant;

/**
 * 게임 규칙 상수.
 *
 * [FE 정합성]
 *   bullet-dodge/src/core/constants.ts 의 GAME_DURATION_SEC, PHASE_DURATION_SEC와
 *   반드시 동일해야 한다. FE 변경 시 양쪽 같이 갱신.
 */
public final class BulletDodgeConstants {

    private BulletDodgeConstants() {}

    /** 게임 전체 시간(초). 이 시간을 버티면 클리어. */
    public static final int GAME_DURATION_SEC = 60;

    /**
     * FE 카운트다운(3-2-1) 시간(초). FE의 COUNTDOWN_START와 일치해야 한다.
     * BE 강제 종료 스케줄에 더해, FE PLAYING 60초 + 카운트다운 3초 = 총 63초 후 종료한다.
     */
    public static final int COUNTDOWN_DURATION_SEC = 3;

    /**
     * FE IntroOverlay 노출 시간(초).
     * scheduledStartAt 도달 후 게임 본 진행 시작 전 사용자에게 안내 화면을 보여주는 시간.
     * BE 강제 종료 스케줄에 더해, FE PLAYING 60초 + IntroOverlay 5초 = 총 65초가 게임 진행 시간.
     *
     * 참고: scheduledStartAt 자체는 GameService.MATCH_START_DELAY_SECONDS(7s)로 단일 소스 관리되어
     *       handler.start(room, scheduledStartAt) 인자로 전달된다. 자체 INTRO_DURATION_SEC 상수는 제거.
     */
    public static final int FE_INTRO_OVERLAY_SEC = 5;

    /** 페이즈 전환 주기(초). 60초 / 10초 = 총 6페이즈. */
    public static final int PHASE_DURATION_SEC = 10;

    /** 클리어 시 모든 클리어 플레이어가 갖는 동일 생존시간(초). 동점 판정 보장. */
    public static final double CLEAR_SURVIVAL_TIME_SEC = (double) GAME_DURATION_SEC;

    /**
     * 서버 시각 기반 검증 시 허용 오차(초).
     * 클라가 보낸 survivalTimeSec이 서버 경과시간 + 이 값을 넘으면 의심.
     * 네트워크 지연/시계 차이 흡수용 여유분.
     */
    public static final double SURVIVAL_TIME_TOLERANCE_SEC = 2.0;
}
