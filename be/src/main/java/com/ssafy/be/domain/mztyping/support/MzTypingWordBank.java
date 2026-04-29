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
     * 짧은 MZ/일상형 한글 단어 (라운드당 15개 중복 없이 뽑음).
     * 풀 크기는 {@link com.ssafy.be.domain.mztyping.service.MzTypingHandler}의
     * WORDS_PER_ROUND(15)보다 충분히 커야 한다.
     */
    private static final List<String> POOL = List.of(
            "밤티", "꺼드럭", "억까", "억텐", "알빠노", "중꺾마", "킹받네", "도파민", "현타", "아자스",
            "개큰", "유죄", "무지성", "긁?", "레전드", "GOAT", "스불재", "억울핑", "당모치", "낄끼빠빠",
            "갓생", "뇌절", "억까금지", "어쩔티비", "저쩔티비", "드가자", "가보자고", "국룰", "근본", "비상",
            "개이득", "마상", "심쿵", "플러팅", "썸", "유교걸", "유교보이", "혼틈", "맛도리", "별다줄",
            "뉴진스럽다", "럭키비키", "슬세권", "편맥", "반모", "내또출", "갬성", "힙하다", "킹정", "씹가능",
            "찐텐", "억지감성", "정뚝떨", "사바사", "머선129", "군싹", "혼코노", "웃안웃", "내돈내산", "일잘러"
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
