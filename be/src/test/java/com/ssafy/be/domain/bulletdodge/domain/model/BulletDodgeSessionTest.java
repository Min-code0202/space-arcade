package com.ssafy.be.domain.bulletdodge.domain.model;

import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;

import java.time.Instant;
import java.util.LinkedHashMap;
import java.util.Map;
import java.util.concurrent.CountDownLatch;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.TimeUnit;

import static org.assertj.core.api.Assertions.assertThat;

class BulletDodgeSessionTest {

    private static BulletDodgeSession session(int playerCount) {
        Map<Long, String> players = new LinkedHashMap<>();
        for (int i = 1; i <= playerCount; i++) {
            players.put((long) i, "p" + i);
        }
        return new BulletDodgeSession("s1", 42L, Instant.now(), players);
    }

    @Test
    @DisplayName("초기 상태 - 모두 alive, totalCount/aliveCount 일치")
    void 초기_상태() {
        var s = session(4);
        assertThat(s.totalCount()).isEqualTo(4);
        assertThat(s.aliveCount()).isEqualTo(4);
        assertThat(s.isAllFinished()).isFalse();
    }

    @Test
    @DisplayName("markDead - alive 카운트 감소, 본인 isFinished")
    void markDead_정상() {
        var s = session(3);
        boolean applied = s.markDead(2L, 30.0);

        assertThat(applied).isTrue();
        assertThat(s.aliveCount()).isEqualTo(2);
        assertThat(s.participant(2L).orElseThrow().survivalTimeSec()).isEqualTo(30.0);
    }

    @Test
    @DisplayName("이미 결과 확정된 참가자에게 markDead/markCleared 재호출하면 false 반환 + 상태 보존")
    void 중복_보고_방어() {
        var s = session(2);
        s.markDead(1L, 25.0);
        boolean second = s.markDead(1L, 50.0);
        boolean clearAfterDead = s.markCleared(1L);

        assertThat(second).isFalse();
        assertThat(clearAfterDead).isFalse();
        assertThat(s.participant(1L).orElseThrow().survivalTimeSec()).isEqualTo(25.0); // 변경 X
        assertThat(s.participant(1L).orElseThrow().cleared()).isFalse();
    }

    @Test
    @DisplayName("markCleared - cleared=true, survivalTime=60.0")
    void markCleared() {
        var s = session(2);
        s.markCleared(1L);

        var p = s.participant(1L).orElseThrow();
        assertThat(p.cleared()).isTrue();
        assertThat(p.survivalTimeSec()).isEqualTo(60.0);
    }

    @Test
    @DisplayName("isAllFinished - 전원 결과 확정 시 true")
    void isAllFinished() {
        var s = session(3);
        s.markDead(1L, 10.0);
        s.markCleared(2L);
        assertThat(s.isAllFinished()).isFalse();

        s.markDead(3L, 40.0);
        assertThat(s.isAllFinished()).isTrue();
    }

    @Test
    @DisplayName("동시 markDead 호출에도 race 없이 한 번만 적용된다")
    void 동시성_안전() throws Exception {
        var s = session(1);
        int threads = 32;
        ExecutorService pool = Executors.newFixedThreadPool(threads);
        CountDownLatch start = new CountDownLatch(1);
        CountDownLatch done = new CountDownLatch(threads);
        int[] appliedCount = {0};
        Object lock = new Object();

        for (int i = 0; i < threads; i++) {
            final double t = 10.0 + i;
            pool.submit(() -> {
                try {
                    start.await();
                    boolean ok = s.markDead(1L, t);
                    if (ok) {
                        synchronized (lock) { appliedCount[0]++; }
                    }
                } catch (InterruptedException ignored) {
                } finally {
                    done.countDown();
                }
            });
        }
        start.countDown();
        done.await(5, TimeUnit.SECONDS);
        pool.shutdown();

        assertThat(appliedCount[0]).isEqualTo(1);
        assertThat(s.participant(1L).orElseThrow().isFinished()).isTrue();
    }

    @Test
    @DisplayName("participants() 반환 컬렉션은 외부 수정 불가")
    void 참가자_읽기전용() {
        var s = session(2);
        var view = s.participants();
        org.junit.jupiter.api.Assertions.assertThrows(
                UnsupportedOperationException.class,
                () -> view.add(BulletDodgeParticipant.alive(99L, "x"))
        );
    }
}
