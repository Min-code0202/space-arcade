package com.ssafy.be.domain.bulletdodge.service;

import com.ssafy.be.domain.bulletdodge.domain.model.BulletDodgeSession;
import com.ssafy.be.domain.bulletdodge.dto.response.RoundResultResponse.RankEntry;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.springframework.messaging.simp.SimpMessagingTemplate;

import java.time.Instant;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.Mockito.mock;

/**
 * 점수 계산 알고리즘 단위 테스트.
 *
 * 규칙(CLAUDE.md):
 *   1. 생존시간 내림차순
 *   2. 스포츠 랭킹 (공동 N등 k명 → 다음 N+k등)
 *   3. 점수 = 참가자수 - (순위 - 1)
 *   4. 60초 클리어 다수 → 모두 공동 1등 만점
 *   5. 동점은 Double 완전 일치
 */
class BulletDodgeScoringTest {

    private BulletDodgeService service;

    @BeforeEach
    void setUp() {
        // computeRankings는 외부 의존성 안 쓰므로 manager/template 모킹만 (NPE 방지)
        service = new BulletDodgeService(
                mock(BulletDodgeSessionManager.class),
                mock(SimpMessagingTemplate.class)
        );
    }

    private static BulletDodgeSession session(Map<Long, String> players) {
        return new BulletDodgeSession("s", 1L, Instant.now(), players);
    }

    private static Map<Long, String> players(String... names) {
        Map<Long, String> m = new LinkedHashMap<>();
        for (int i = 0; i < names.length; i++) {
            m.put((long) (i + 1), names[i]);
        }
        return m;
    }

    // ============================================================
    // CLAUDE.md 제시 케이스
    // ============================================================

    @Test
    @DisplayName("[CLAUDE.md 예시1] 4명 동점 없음 — 점수 4,3,2,1")
    void example1_4명_동점없음() {
        var s = session(players("A", "B", "C", "D"));
        s.markDead(1L, 58.6);
        s.markDead(2L, 45.0);
        s.markDead(3L, 30.0);
        s.markDead(4L, 15.0);

        List<RankEntry> r = service.computeRankings(s);

        assertThat(r).extracting(RankEntry::userId).containsExactly(1L, 2L, 3L, 4L);
        assertThat(r).extracting(RankEntry::rank).containsExactly(1, 2, 3, 4);
        assertThat(r).extracting(RankEntry::score).containsExactly(4, 3, 2, 1);
    }

    @Test
    @DisplayName("[CLAUDE.md 예시2] 3명 공동 1등 2명 — 점수 3,3,1")
    void example2_공동1등_2명() {
        var s = session(players("A", "B", "C"));
        s.markCleared(1L);    // 60.0
        s.markCleared(2L);    // 60.0
        s.markDead(3L, 25.0);

        List<RankEntry> r = service.computeRankings(s);

        assertThat(r).extracting(RankEntry::rank).containsExactly(1, 1, 3);
        assertThat(r).extracting(RankEntry::score).containsExactly(3, 3, 1);
    }

    // ============================================================
    // 추가 케이스
    // ============================================================

    @Test
    @DisplayName("전원 클리어 — 모두 공동 1등 만점")
    void 전원_클리어() {
        var s = session(players("A", "B", "C", "D"));
        for (long i = 1; i <= 4; i++) s.markCleared(i);

        List<RankEntry> r = service.computeRankings(s);

        assertThat(r).extracting(RankEntry::rank).containsExactly(1, 1, 1, 1);
        assertThat(r).extracting(RankEntry::score).containsExactly(4, 4, 4, 4);
        assertThat(r).extracting(RankEntry::cleared).containsExactly(true, true, true, true);
    }

    @Test
    @DisplayName("전원 같은 시간 사망 — 모두 공동 1등")
    void 전원_동시사망() {
        var s = session(players("A", "B", "C"));
        for (long i = 1; i <= 3; i++) s.markDead(i, 12.5);

        List<RankEntry> r = service.computeRankings(s);

        assertThat(r).extracting(RankEntry::rank).containsExactly(1, 1, 1);
        assertThat(r).extracting(RankEntry::score).containsExactly(3, 3, 3);
    }

    @Test
    @DisplayName("중간 동점 — 1, 2, 3, 3, 5 패턴 (4위 건너뜀)")
    void 중간_동점() {
        var s = session(players("A", "B", "C", "D", "E"));
        s.markDead(1L, 50.0);
        s.markDead(2L, 40.0);
        s.markDead(3L, 30.0);
        s.markDead(4L, 30.0);   // C와 동점
        s.markDead(5L, 10.0);

        List<RankEntry> r = service.computeRankings(s);

        assertThat(r).extracting(RankEntry::rank).containsExactly(1, 2, 3, 3, 5);
        // 점수 = 5 - (rank - 1)
        assertThat(r).extracting(RankEntry::score).containsExactly(5, 4, 3, 3, 1);
    }

    @Test
    @DisplayName("연속 동점 3명 — 1, 2, 2, 2, 5")
    void 연속_동점() {
        var s = session(players("A", "B", "C", "D", "E"));
        s.markCleared(1L);          // 60.0
        s.markDead(2L, 30.0);
        s.markDead(3L, 30.0);
        s.markDead(4L, 30.0);
        s.markDead(5L, 5.0);

        List<RankEntry> r = service.computeRankings(s);

        assertThat(r).extracting(RankEntry::rank).containsExactly(1, 2, 2, 2, 5);
        assertThat(r).extracting(RankEntry::score).containsExactly(5, 4, 4, 4, 1);
    }

    @Test
    @DisplayName("정렬: 입력 순서와 무관하게 생존시간 내림차순")
    void 정렬_무관() {
        var s = session(players("A", "B", "C"));
        // 일부러 시간 역순으로 보고
        s.markDead(1L, 5.0);
        s.markDead(2L, 50.0);
        s.markDead(3L, 25.0);

        List<RankEntry> r = service.computeRankings(s);

        assertThat(r).extracting(RankEntry::userId).containsExactly(2L, 3L, 1L);
        assertThat(r).extracting(RankEntry::score).containsExactly(3, 2, 1);
    }

    @Test
    @DisplayName("아직 alive인 참가자가 남아있으면 0초 사망 처리되어 마지막 순위")
    void alive_남은_경우() {
        var s = session(players("A", "B"));
        s.markDead(1L, 30.0);
        // userId=2는 alive 그대로 (외부 타임아웃 같은 비정상 흐름 방어)

        List<RankEntry> r = service.computeRankings(s);

        assertThat(r).extracting(RankEntry::userId).containsExactly(1L, 2L);
        assertThat(r).extracting(RankEntry::rank).containsExactly(1, 2);
        assertThat(r.get(1).survivalTimeSec()).isEqualTo(0.0);
    }

    @Test
    @DisplayName("빈 세션 → 빈 결과")
    void 빈_세션() {
        var s = session(players());
        assertThat(service.computeRankings(s)).isEmpty();
    }

    @Test
    @DisplayName("1명만 있는 경우 — 무조건 1등 만점")
    void 한명_세션() {
        var s = session(players("A"));
        s.markDead(1L, 22.0);

        List<RankEntry> r = service.computeRankings(s);

        assertThat(r).hasSize(1);
        assertThat(r.get(0).rank()).isEqualTo(1);
        assertThat(r.get(0).score()).isEqualTo(1);
    }
}
