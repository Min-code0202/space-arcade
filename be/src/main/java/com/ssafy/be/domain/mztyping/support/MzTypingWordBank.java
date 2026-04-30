package com.ssafy.be.domain.mztyping.support;

import java.util.ArrayList;
import java.util.Collections;
import java.util.List;
import java.util.concurrent.ThreadLocalRandom;

/**
 * MZ 타이핑용 인메모리 한글 단어 풀. DB(sentence)를 쓰지 않고 여기서만 추첨한다.
 */
public final class MzTypingWordBank {

    /**
     * 짧은 MZ/일상형 한글 단어 (라운드당 WORDS_PER_ROUND개 중복 없이 뽑음).
     * 풀 크기는 {@link com.ssafy.be.domain.mztyping.service.MzTypingHandler}의
     * WORDS_PER_ROUND보다 충분히 커야 한다.
     */

    private static final List<String> POOL = List.of(
            "밤티",
            "꺼드럭대다",
            "억까",
            "억텐",
            "알빠노",
            "퇴근마렵다",
            "현타",
            "아자스",
            "개큰",
            "긁?",
            "레게노",
            "GOAT",
            "스불재",
            "억울핑",
            "당모치",
            "갓생",
            "뇌절",
            "억까금지",
            "어쩔티비",
            "저쩔티비",
            "드가자",
            "가보자고",
            "분좋카",
            "국룰",
            "근본",
            "슬세권",
            "내또출",
            "갬성",
            "힙하다",
            "킹정",
            "쌉가능",
            "찐텐",
            "느좋카",
            "사바사",
            "머선129",
            "군침이싹",
            "내돈내산",
            "일잘러",
            "느좋",
            "야르",
            "샤갈",
            "영크크",
            "난리자베스",
            "윤정아 윤정아 왜요 쌤",
            "장원영 주파수",
            "두쫀쿠",
            "귀하게자란내가",
            "할래말래",
            "왼얼사",
            "낋여오거라",
            "허거덩거덩스",
            "넘어갈게요",
            "버터떡"
    );

    private MzTypingWordBank() {
    }

    public static List<String> pickDistinctRandom(int count) {
        if (count <= 0) {
            return List.of();
        }
        if (POOL.size() < count) {
            throw new IllegalStateException(
                    "MzTypingWordBank pool size " + POOL.size() + " < requested " + count
            );
        }
        List<String> copy = new ArrayList<>(POOL);
        Collections.shuffle(copy, ThreadLocalRandom.current());
        return List.copyOf(copy.subList(0, count));
    }
}
