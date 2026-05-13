package com.ssafy.be.domain.bulletdodge.model;

import lombok.Builder;

/**
 * BulletDodge 개인별 라운드 결과. Redis에 user별 1 row.
 * - survivalTimeSec: 생존 시간 (사망 시점). null이면 alive.
 * - finished: true면 결과 확정 (dead 또는 cleared).
 * - cleared: 60초 생존 완료 여부.
 */
@Builder
public record BulletDodgePlayer(
        Long userId,
        String nickname,
        Double survivalTimeSec,
        boolean finished,
        boolean cleared
) {
    public static BulletDodgePlayer alive(Long userId, String nickname) {
        return BulletDodgePlayer.builder()
                .userId(userId)
                .nickname(nickname)
                .survivalTimeSec(null)
                .finished(false)
                .cleared(false)
                .build();
    }

    public BulletDodgePlayer markDead(double survivalTimeSec) {
        return BulletDodgePlayer.builder()
                .userId(userId)
                .nickname(nickname)
                .survivalTimeSec(survivalTimeSec)
                .finished(true)
                .cleared(false)
                .build();
    }

    public BulletDodgePlayer markCleared(double survivalTimeSec) {
        return BulletDodgePlayer.builder()
                .userId(userId)
                .nickname(nickname)
                .survivalTimeSec(survivalTimeSec)
                .finished(true)
                .cleared(true)
                .build();
    }
}
