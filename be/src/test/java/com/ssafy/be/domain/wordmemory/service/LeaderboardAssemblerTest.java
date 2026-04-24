package com.ssafy.be.domain.wordmemory.service;

import com.ssafy.be.domain.wordmemory.dto.outbound.LeaderboardSnapshot;
import com.ssafy.be.domain.wordmemory.dto.outbound.LeaderboardSnapshot.RankEntry;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.springframework.data.redis.core.DefaultTypedTuple;
import org.springframework.data.redis.core.ZSetOperations.TypedTuple;

import java.util.Collection;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.when;

/**
 * 공동 순위 계산 로직 단위 테스트.
 *
 * 규칙: 같은 점수는 같은 순위, 다음 순위는 건너뛰기 (1, 2, 3, 3, 5).
 * Redis는 모킹 (scoreService.getNicknames만 사용), 나머지는 순수 자바 로직.
 */
class LeaderboardAssemblerTest {

    private WordMemoryScoreService scoreService;
    private LeaderboardAssembler assembler;

    @BeforeEach
    void setUp() {
        scoreService = mock(WordMemoryScoreService.class);
        assembler = new LeaderboardAssembler(scoreService);

        // 닉네임은 항상 "nick-{userId}" 형태로 stub (테스트마다 따로 안 만들어도 되게)
        when(scoreService.getNicknames(anyString(), any())).thenAnswer(inv -> {
            Collection<String> ids = inv.getArgument(1);
            Map<String, String> map = new LinkedHashMap<>();
            ids.forEach(id -> map.put(id, "nick-" + id));
            return map;
        });
    }

    @Test
    @DisplayName("전원 동점이면 모두 같은 순위(1등)")
    void 공동순위_전원_동점() {
        // 5명 모두 7점 → 모두 rank=1
        var raw = new WordMemoryScoreService.NeighborhoodRanking(
                null,
                List.of(
                        tuple("u1", 7),
                        tuple("u2", 7),
                        tuple("u3", 7),
                        tuple("u4", 7),
                        tuple("u5", 7)
                ),
                1, 5, 0L  // myRank, totalPlayers, startRank0Based
        );

        LeaderboardSnapshot snap = assembler.assemble("s1", "u3", raw);

        assertThat(snap.neighbors())
                .extracting(RankEntry::rank)
                .containsExactly(1, 1, 1, 1, 1);
        assertThat(snap.totalPlayers()).isEqualTo(5);
    }

    @Test
    @DisplayName("부분 동점: (12,11,9,9,6) → 순위 (1,2,3,3,5) — 4위 건너뜀")
    void 공동순위_부분_동점() {
        // 1등부터 5등까지 한 화면에 다 보이는 경우 (startRank0Based=0)
        var raw = new WordMemoryScoreService.NeighborhoodRanking(
                null,
                List.of(
                        tuple("u1", 12),
                        tuple("u2", 11),
                        tuple("u3", 9),
                        tuple("u4", 9),
                        tuple("u5", 6)
                ),
                3, 5, 0L
        );

        LeaderboardSnapshot snap = assembler.assemble("s1", "u3", raw);

        assertThat(snap.neighbors())
                .extracting(RankEntry::rank)
                .containsExactly(1, 2, 3, 3, 5);
    }

    @Test
    @DisplayName("점수 전부 다름: 단순 증가 순위 (1,2,3,4,5)")
    void 공동순위_점수_전부_다름() {
        var raw = new WordMemoryScoreService.NeighborhoodRanking(
                null,
                List.of(
                        tuple("u1", 10),
                        tuple("u2", 8),
                        tuple("u3", 6),
                        tuple("u4", 4),
                        tuple("u5", 2)
                ),
                1, 5, 0L
        );

        LeaderboardSnapshot snap = assembler.assemble("s1", "u1", raw);

        assertThat(snap.neighbors())
                .extracting(RankEntry::rank)
                .containsExactly(1, 2, 3, 4, 5);
    }

    @Test
    @DisplayName("startRank0Based가 0이 아닐 때도 공동순위가 정확히 계산된다")
    void 공동순위_startRank_오프셋() {
        // 전체 10명 중 내 위치가 중간이라 2등(startRank0Based=1)부터 보이는 케이스
        // 점수: (11, 9, 9, 6) → 순위: (2, 3, 3, 5)
        var raw = new WordMemoryScoreService.NeighborhoodRanking(
                tuple("leader", 12),
                List.of(
                        tuple("u2", 11),
                        tuple("u3", 9),
                        tuple("u4", 9),
                        tuple("u5", 6)
                ),
                3, 10, 1L
        );

        LeaderboardSnapshot snap = assembler.assemble("s1", "u3", raw);

        assertThat(snap.leader().rank()).isEqualTo(1);
        assertThat(snap.neighbors())
                .extracting(RankEntry::rank)
                .containsExactly(2, 3, 3, 5);
    }

    @Test
    @DisplayName("isMe 플래그는 viewerId와 일치하는 엔트리에만 true")
    void isMe_플래그() {
        var raw = new WordMemoryScoreService.NeighborhoodRanking(
                null,
                List.of(
                        tuple("alice", 10),
                        tuple("bob", 8),
                        tuple("carol", 6)
                ),
                2, 3, 0L
        );

        LeaderboardSnapshot snap = assembler.assemble("s1", "bob", raw);

        assertThat(snap.neighbors())
                .extracting(RankEntry::userId, RankEntry::isMe)
                .containsExactly(
                        org.assertj.core.groups.Tuple.tuple("alice", false),
                        org.assertj.core.groups.Tuple.tuple("bob", true),
                        org.assertj.core.groups.Tuple.tuple("carol", false)
                );
    }

    @Test
    @DisplayName("totalPlayers=0 이면 빈 스냅샷 반환")
    void 빈_세션() {
        var raw = WordMemoryScoreService.NeighborhoodRanking.empty();

        LeaderboardSnapshot snap = assembler.assemble("s1", "u1", raw);

        assertThat(snap.totalPlayers()).isZero();
        assertThat(snap.neighbors()).isEmpty();
        assertThat(snap.leader()).isNull();
    }

    private static TypedTuple<String> tuple(String userId, double score) {
        return new DefaultTypedTuple<>(userId, score);
    }
}
