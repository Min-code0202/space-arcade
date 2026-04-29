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
     * 게임 시작 전 대기 시간(초). FE 룰렛/포탈 + 라운드간 결과 화면 + 실제 인트로 노출 5초.
     * BE는 serverStartAt을 (now + INTRO_DURATION_SEC)으로 보내고,
     * 종료 스케줄에 이 시간을 추가해 대기 + 카운트다운 + 게임 = 80초로 잡는다.
     *
     * 내역 (라운드 2+ 기준): GameService.DELAY_SECONDS=3 후 start() 실행 → 그 시점부터 17초 뒤 게임 시작.
     *   - GAME_INTERMEDIATE_RANK 결과 화면 5.0s + 룰렛(SlotReveal) 6.4s + 포탈(PortalTransition) 3.0s ≈ 14.4초
     *   - GAME_LOAD부터 start()까지 3초 → start 시점에 App 마운트까지 11.4초 남음
     *   - 그 위로 5초 인트로 노출 → 17초 ≒ 11.4 + 5
     * 라운드 1은 결과 화면이 없어 인트로가 약 10초로 길게 노출되지만, 첫 게임 룰 익히는 데 무리 없음.
     * FE 룰렛/포탈/결과 화면 길이가 바뀌면 이 값도 조정 필요.
     */
    public static final int INTRO_DURATION_SEC = 17;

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
