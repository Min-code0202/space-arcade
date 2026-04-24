package com.ssafy.be.domain.bulletdodge.domain.model;

import com.ssafy.be.domain.bulletdodge.constant.BulletDodgeConstants;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;

import static org.assertj.core.api.Assertions.assertThat;

class BulletDodgeParticipantTest {

    @Test
    @DisplayName("alive() — 시작 시점 상태는 살아있고 결과 없음")
    void alive() {
        var p = BulletDodgeParticipant.alive(1L, "철수");
        assertThat(p.isAlive()).isTrue();
        assertThat(p.isFinished()).isFalse();
        assertThat(p.survivalTimeSec()).isNull();
        assertThat(p.cleared()).isFalse();
    }

    @Test
    @DisplayName("markDead — survivalTime 기록, finished 전환")
    void markDead() {
        var dead = BulletDodgeParticipant.alive(1L, "철수").markDead(45.3);

        assertThat(dead.isFinished()).isTrue();
        assertThat(dead.isAlive()).isFalse();
        assertThat(dead.survivalTimeSec()).isEqualTo(45.3);
        assertThat(dead.cleared()).isFalse();
    }

    @Test
    @DisplayName("markCleared — survivalTime은 항상 60.0 고정 (동점 보장)")
    void markCleared() {
        var cleared = BulletDodgeParticipant.alive(1L, "철수").markCleared();

        assertThat(cleared.isFinished()).isTrue();
        assertThat(cleared.cleared()).isTrue();
        assertThat(cleared.survivalTimeSec())
                .isEqualTo(BulletDodgeConstants.CLEAR_SURVIVAL_TIME_SEC);
    }

    @Test
    @DisplayName("불변성 — 변환 메서드는 항상 새 record 반환")
    void immutability() {
        var alive = BulletDodgeParticipant.alive(1L, "철수");
        var dead = alive.markDead(20.0);

        assertThat(alive).isNotSameAs(dead);
        assertThat(alive.isAlive()).isTrue();   // 원본은 그대로
    }
}
