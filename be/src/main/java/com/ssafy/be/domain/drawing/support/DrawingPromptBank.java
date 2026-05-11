package com.ssafy.be.domain.drawing.support;

import java.util.ArrayList;
import java.util.Collections;
import java.util.List;
import java.util.concurrent.ThreadLocalRandom;

/**
 * Draw-AI 키워드 풀.
 *
 * FE 모델의 49개 클래스 중 학습 정확도가 낮은 5개(bench/moon/dog/table/bridge)를 출제에서 제외한 44개.
 * 영문 클래스 키로 broadcast — FE가 KO/EMOJI 매핑.
 * FE fe/src/games/DRAWING/game/data/classes.ts 의 PROMPT_POOL과 동일 셋.
 */
public final class DrawingPromptBank {

    private static final List<String> POOL = List.of(
            "airplane", "apple", "banana", "bed",
            "bicycle", "bird", "bus", "butterfly",
            "camera", "car", "cat", "chair", "clock",
            "cloud", "cup", "door", "eye",
            "fish", "flower", "hamburger", "hat", "helicopter",
            "house", "ice cream", "key", "knife", "lightning",
            "mountain", "pants", "pencil", "pizza",
            "radio", "rainbow", "scissors", "snowman", "soccer ball",
            "spoon", "star", "sun", "t-shirt",
            "telephone", "train", "tree", "umbrella"
    );

    private DrawingPromptBank() {
    }

    /** 한 게임 동안 중복 없이 N개 추첨 — caller가 라운드별로 1개씩 사용. */
    public static List<String> pickDistinctRandom(int count) {
        if (count <= 0) {
            return List.of();
        }
        if (POOL.size() < count) {
            throw new IllegalStateException(
                    "DrawingPromptBank pool size " + POOL.size() + " < requested " + count
            );
        }
        List<String> copy = new ArrayList<>(POOL);
        Collections.shuffle(copy, ThreadLocalRandom.current());
        return List.copyOf(copy.subList(0, count));
    }
}
