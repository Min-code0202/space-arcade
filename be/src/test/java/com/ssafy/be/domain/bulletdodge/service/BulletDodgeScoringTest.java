package com.ssafy.be.domain.bulletdodge.service;

import com.ssafy.be.domain.bulletdodge.domain.model.BulletDodgeSession;
import com.ssafy.be.domain.bulletdodge.dto.response.BulletDodgeEndResponse.RankEntry;
import com.ssafy.be.domain.room.repository.RoomTotalScoreRepository;
import com.ssafy.be.domain.room.scheduler.RoomScheduler;
import com.ssafy.be.domain.user.repository.GuestRepository;
import com.ssafy.be.global.websocket.publisher.RoomPublisher;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.springframework.context.ApplicationEventPublisher;

import java.time.Instant;
import java.util.List;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.Mockito.mock;

/**
 * 점수 계산 알고리즘 단위 테스트.
 *
 * 규칙(CLAUDE.md):
 *   1. 생존시간 내림차순
 *   2. 스포츠 랭킹 (공동 N등 k명 → 다음 N+k등)
 *   3. 점수 = expectedParticipantCount - (순위 - 1)
 *   4. 60초 클리어 다수 → 모두 공동 1등 만점
 *   5. 동점은 Double 완전 일치
 *
 * computeRankings()는 외부 의존성 안 쓰는 순수 함수라 외부 컴포넌트는 모킹만.
 */
class BulletDodgeScoringTest {

    private BulletDodgeHandler handler;

    @BeforeEach
    void setUp() {
        handler = new BulletDodgeHandler(
                mock(BulletDodgeSessionManager.class),
                mock(RoomScheduler.class),
                mock(RoomPublisher.class),
                mock(RoomTotalScoreRepository.class),
                mock(GuestRepository.class),
                mock(ApplicationEventPublisher.class)
        );
    }

    private static BulletDodgeSession session(int expected) {
        return new BulletDodgeSession("s", 1L, Instant.now(), expected);
    }

    // ============================================================
    // CLAUDE.md 제시 케이스
    // ============================================================

    @Test
    @DisplayName("[예시1] 4명 동점 없음 — 점수 4,3,2,1")
    void example1_4명_동점없음() {
        var s = session(4);
        s.markDead(1L, "A", 58.6);
        s.markDead(2L, "B", 45.0);
        s.markDead(3L, "C", 30.0);
        s.markDead(4L, "D", 15.0);

        List<RankEntry> r = handler.computeRankings(s);

        assertThat(r).extracting(RankEntry::userId).containsExactly(1L, 2L, 3L, 4L);
        assertThat(r).extracting(RankEntry::rank).containsExactly(1, 2, 3, 4);
        assertThat(r).extracting(RankEntry::score).containsExactly(4, 3, 2, 1);
    }

    @Test
    @DisplayName("[예시2] 3명 공동 1등 2명 — 점수 3,3,1")
    void example2_공동1등_2명() {
        var s = session(3);
        s.markCleared(1L, "A");
        s.markCleared(2L, "B");
        s.markDead(3L, "C", 25.0);

        List<RankEntry> r = handler.computeRankings(s);

        assertThat(r).extracting(RankEntry::rank).containsExactly(1, 1, 3);
        assertThat(r).extracting(RankEntry::score).containsExactly(3, 3, 1);
    }

    // ============================================================
    // 추가 케이스
    // ============================================================

    @Test
    @DisplayName("전원 클리어 — 모두 공동 1등 만점")
    void 전원_클리어() {
        var s = session(4);
        for (long i = 1; i <= 4; i++) s.markCleared(i, "p" + i);

        List<RankEntry> r = handler.computeRankings(s);

        assertThat(r).extracting(RankEntry::rank).containsExactly(1, 1, 1, 1);
        assertThat(r).extracting(RankEntry::score).containsExactly(4, 4, 4, 4);
        assertThat(r).extracting(RankEntry::cleared).containsExactly(true, true, true, true);
    }

    @Test
    @DisplayName("전원 같은 시간 사망 — 모두 공동 1등")
    void 전원_동시사망() {
        var s = session(3);
        for (long i = 1; i <= 3; i++) s.markDead(i, "p" + i, 12.5);

        List<RankEntry> r = handler.computeRankings(s);

        assertThat(r).extracting(RankEntry::rank).containsExactly(1, 1, 1);
        assertThat(r).extracting(RankEntry::score).containsExactly(3, 3, 3);
    }

    @Test
    @DisplayName("중간 동점 — 1, 2, 3, 3, 5 패턴 (4위 건너뜀)")
    void 중간_동점() {
        var s = session(5);
        s.markDead(1L, "A", 50.0);
        s.markDead(2L, "B", 40.0);
        s.markDead(3L, "C", 30.0);
        s.markDead(4L, "D", 30.0);
        s.markDead(5L, "E", 10.0);

        List<RankEntry> r = handler.computeRankings(s);

        assertThat(r).extracting(RankEntry::rank).containsExactly(1, 2, 3, 3, 5);
        assertThat(r).extracting(RankEntry::score).containsExactly(5, 4, 3, 3, 1);
    }

    @Test
    @DisplayName("연속 동점 3명 — 1, 2, 2, 2, 5")
    void 연속_동점() {
        var s = session(5);
        s.markCleared(1L, "A");
        s.markDead(2L, "B", 30.0);
        s.markDead(3L, "C", 30.0);
        s.markDead(4L, "D", 30.0);
        s.markDead(5L, "E", 5.0);

        List<RankEntry> r = handler.computeRankings(s);

        assertThat(r).extracting(RankEntry::rank).containsExactly(1, 2, 2, 2, 5);
        assertThat(r).extracting(RankEntry::score).containsExactly(5, 4, 4, 4, 1);
    }

    @Test
    @DisplayName("정렬: 보고 순서와 무관하게 생존시간 내림차순")
    void 정렬_무관() {
        var s = session(3);
        s.markDead(1L, "A", 5.0);
        s.markDead(2L, "B", 50.0);
        s.markDead(3L, "C", 25.0);

        List<RankEntry> r = handler.computeRankings(s);

        assertThat(r).extracting(RankEntry::userId).containsExactly(2L, 3L, 1L);
        assertThat(r).extracting(RankEntry::score).containsExactly(3, 2, 1);
    }

    @Test
    @DisplayName("expectedCount=0 → 빈 결과")
    void 빈_세션() {
        var s = session(0);
        assertThat(handler.computeRankings(s)).isEmpty();
    }

    @Test
    @DisplayName("1명만 있는 경우 — 무조건 1등 만점")
    void 한명_세션() {
        var s = session(1);
        s.markDead(1L, "A", 22.0);

        List<RankEntry> r = handler.computeRankings(s);

        assertThat(r).hasSize(1);
        assertThat(r.get(0).rank()).isEqualTo(1);
        assertThat(r.get(0).score()).isEqualTo(1);
    }
}
