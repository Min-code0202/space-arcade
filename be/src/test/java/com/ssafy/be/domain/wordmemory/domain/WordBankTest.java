package com.ssafy.be.domain.wordmemory.domain;

import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;

import java.util.HashSet;
import java.util.List;
import java.util.Set;
import java.util.stream.IntStream;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

class WordBankTest {

    /**
     * 테스트용 단어 풀.
     * 셔플 후 우연히 같은 순서가 나올 확률을 무시해도 될 만큼 길게 잡는다 (n! 분의 1).
     */
    private static final List<String> POOL = IntStream.range(0, 30)
            .mapToObj(i -> "word" + i)
            .toList();

    @Test
    @DisplayName("같은 sessionSeed면 동일한 공유 세트가 반환된다 (재현성)")
    void pickSharedSet_같은_seed면_같은_결과() {
        WordBank bank = new WordBank(POOL);

        List<String> first = bank.pickSharedSet(42L, 10);
        List<String> second = bank.pickSharedSet(42L, 10);

        assertThat(first).isEqualTo(second);
    }

    @Test
    @DisplayName("다른 sessionSeed면 다른 공유 세트가 나올 가능성이 높다 (시드 영향)")
    void pickSharedSet_다른_seed면_다른_결과() {
        WordBank bank = new WordBank(POOL);

        List<String> a = bank.pickSharedSet(1L, 10);
        List<String> b = bank.pickSharedSet(2L, 10);

        // 30개 중 10개를 다른 seed로 골랐을 때 완전히 동일할 확률은 사실상 0
        assertThat(a).isNotEqualTo(b);
    }

    @Test
    @DisplayName("count가 풀 크기를 초과하면 IllegalArgumentException")
    void pickSharedSet_count_초과시_예외() {
        WordBank bank = new WordBank(POOL);

        assertThatThrownBy(() -> bank.pickSharedSet(0L, POOL.size() + 1))
                .isInstanceOf(IllegalArgumentException.class)
                .hasMessageContaining("초과");
    }

    @Test
    @DisplayName("플레이어별 셔플은 멤버는 동일하지만 순서는 다르다")
    void shuffleForPlayer_같은_세트_다른_순서() {
        WordBank bank = new WordBank(POOL);
        List<String> sharedSet = bank.pickSharedSet(100L, 20);

        List<String> player1 = bank.shuffleForPlayer(sharedSet, 1L);
        List<String> player2 = bank.shuffleForPlayer(sharedSet, 2L);

        // 멤버 집합 동일 (공정성)
        assertThat(new HashSet<>(player1)).isEqualTo(new HashSet<>(sharedSet));
        assertThat(new HashSet<>(player2)).isEqualTo(new HashSet<>(sharedSet));

        // 순서는 다름 (컨닝 차단). 20! 중 우연 일치는 무시 가능.
        assertThat(player1).isNotEqualTo(player2);
    }

    @Test
    @DisplayName("같은 playerSeed면 셔플 결과도 동일하다 (재현성)")
    void shuffleForPlayer_같은_seed면_같은_순서() {
        WordBank bank = new WordBank(POOL);
        List<String> sharedSet = bank.pickSharedSet(100L, 20);

        List<String> first = bank.shuffleForPlayer(sharedSet, 7L);
        List<String> second = bank.shuffleForPlayer(sharedSet, 7L);

        assertThat(first).isEqualTo(second);
    }

    @Test
    @DisplayName("생성자에 변경 가능한 리스트를 넘겨도 내부 상태는 영향 없다 (방어적 복사)")
    void 생성자_방어적_복사() {
        java.util.ArrayList<String> mutable = new java.util.ArrayList<>(POOL);
        WordBank bank = new WordBank(mutable);

        mutable.clear();

        // 외부 변경에 영향받지 않고 동작해야 함
        Set<String> picked = new HashSet<>(bank.pickSharedSet(0L, 10));
        assertThat(picked).hasSize(10);
    }
}
