package com.ssafy.be.domain.bulletdodge.domain.model;

import com.ssafy.be.domain.bulletdodge.constant.BulletDodgeConstants;

/**
 * 한 플레이어의 라운드 상태.
 *
 * [왜 record / 불변]
 *   사망과 클리어는 라운드당 정확히 1회 발생하는 단발 이벤트.
 *   불변으로 두고 ConcurrentMap.compute() 로 atomic 교체하는 게 깔끔.
 *
 * [survivalTimeSec 의미]
 *   - null  → 아직 살아있음 (라운드 진행 중)
 *   - 값 있음 + cleared=false → 사망. 사망 시점의 생존시간(초)
 *   - 값 있음 + cleared=true  → 60초 클리어. 모든 클리어자가 동일값(60.0) 보장
 *
 * [동점 판정]
 *   점수 계산은 survivalTimeSec의 Double 완전 일치로 동점 처리.
 *   cleared 플래그를 별도로 두는 이유는 "어떻게 끝났는가"를 결과 응답에서 표시하기 위함.
 */
public record BulletDodgeParticipant(
        Long userId,
        String nickname,
        Double survivalTimeSec,   // null = 아직 살아있음
        boolean cleared            // true = 60초 클리어
) {

    /** 라운드 시작 시점의 상태: 살아있고 결과 없음. */
    public static BulletDodgeParticipant alive(Long userId, String nickname) {
        return new BulletDodgeParticipant(userId, nickname, null, false);
    }

    /** 사망 또는 클리어로 결과가 확정된 상태인가. */
    public boolean isFinished() {
        return survivalTimeSec != null;
    }

    /** 아직 살아있고 결과 미확정. */
    public boolean isAlive() {
        return survivalTimeSec == null;
    }

    /**
     * 사망 처리. 새 record 반환 (불변).
     *
     * @param survivalTimeSec 클라가 보고한 생존 시간(초). 0 이상 60 이하.
     */
    public BulletDodgeParticipant markDead(double survivalTimeSec) {
        return new BulletDodgeParticipant(userId, nickname, survivalTimeSec, false);
    }

    /**
     * 클리어 처리. 모든 클리어자의 survivalTimeSec를 60.0으로 동일하게 고정해서
     * Double 완전 일치 동점 판정에 안전하게 한다.
     */
    public BulletDodgeParticipant markCleared() {
        return new BulletDodgeParticipant(
                userId, nickname,
                BulletDodgeConstants.CLEAR_SURVIVAL_TIME_SEC,
                true
        );
    }
}
