package com.ssafy.be.domain.wordmemory.domain;

import java.util.ArrayList;
import java.util.Collections;
import java.util.List;
import java.util.Random;

/**
 * 단어 풀 (WordBank).
 *
 * 전체 단어 풀에서 무작위로 N개를 뽑고, 플레이어마다 다른 순서로 셔플한다.
 *
 * [왜 플레이어별로 다른 순서?]
 *   - 모두 같은 순서면 "1번 칸에 pyramid가 있다"는 정보가 옆자리 힐끗으로 공유됨
 *   - 단어 세트는 같지만 배치만 다르게 → 공정성 유지 + 컨닝 차단
 *
 * [왜 Random을 매번 생성하지 않고 seed 기반?]
 *   - 같은 방의 모든 플레이어는 같은 단어 세트를 받아야 공정
 *   - seed는 게임 시작 시 한 번만 생성되어 세션 전체에서 공유
 *   - 셔플만 플레이어별 seed로 따로 돌림
 */
public class WordBank {

    private final List<String> allWords;

    public WordBank(List<String> allWords) {
        // 방어적 복사 - 외부에서 전달받은 리스트 변경되어도 영향 없게
        this.allWords = List.copyOf(allWords);
    }

    /**
     * 방 전체가 공유할 단어 세트를 뽑는다.
     * 같은 sessionSeed면 같은 결과 → 테스트 reproducibility 확보.
     *
     * @param sessionSeed 세션 단위 시드 (방마다 하나)
     * @param count       뽑을 단어 개수
     * @return 공유 단어 세트. sessionSeed로 결정론적으로 섞인 순서이며,
     *         플레이어별 추가 셔플(shuffleForPlayer)이 이 순서를 다시 뒤집는다.
     */
    public List<String> pickSharedSet(long sessionSeed, int count) {
        if (count > allWords.size()) {
            throw new IllegalArgumentException(
                    "요청 단어 개수(" + count + ")가 풀 크기(" + allWords.size() + ")를 초과합니다"
            );
        }
        List<String> pool = new ArrayList<>(allWords);
        Collections.shuffle(pool, new Random(sessionSeed));
        return List.copyOf(pool.subList(0, count));
    }

    /**
     * 플레이어에게 내려줄 단어 목록. 같은 세트를 받지만 순서만 다름.
     *
     * @param sharedSet     방 전체 공유 단어 세트
     * @param playerSeed    플레이어별 시드 (userId.hashCode() + sessionSeed 조합 권장)
     */
    public List<String> shuffleForPlayer(List<String> sharedSet, long playerSeed) {
        List<String> copy = new ArrayList<>(sharedSet);
        Collections.shuffle(copy, new Random(playerSeed));
        return List.copyOf(copy);
    }
}