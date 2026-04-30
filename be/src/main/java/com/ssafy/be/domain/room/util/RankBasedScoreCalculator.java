package com.ssafy.be.domain.room.util;

import java.util.ArrayList;
import java.util.List;
import java.util.function.ToDoubleFunction;

/**
 * 미니게임 누적 점수 변환 유틸.
 * 게임별 raw score scale 차이(예: DASH 수천 점 vs MZ 수백 점)를 흡수해
 * 플랫폼 z합산이 왜곡되지 않도록 "1224 competition ranking → N − rank + 1" 규칙으로 통일.
 *
 * 사용법:
 *   - rank가 이미 계산되어 있으면 {@link #convert(int, int)} 한 줄로 끝.
 *   - 점수 정렬된 리스트만 있으면 {@link #compute(List, ToDoubleFunction, int)}가
 *     1224 ranking 계산까지 같이 처리(동점자는 같은 rank, 다음은 동점자 수만큼 skip).
 *
 * 솔로 플레이(n=1) 또는 비정상 케이스(rank > n) 방어를 위해 최소 1점 가드.
 */
public final class RankBasedScoreCalculator {

    private RankBasedScoreCalculator() {}

    /**
     * 단일 rank → 누적 점수 변환. {@code N − rank + 1}, 최소 1점.
     */
    public static double convert(int rank, int totalParticipants) {
        return Math.max(1, totalParticipants - rank + 1);
    }

    /**
     * 점수 내림차순으로 미리 정렬된 리스트에 1224 competition ranking 적용 + 변환.
     * 동점자는 같은 rank, 다음은 동점자 수만큼 skip (예: 1, 2, 2, 4, 5).
     *
     * @param sorted 점수 내림차순으로 정렬된 리스트 (caller가 sort 책임)
     * @param scoreExtractor 동점 비교용 점수 추출 함수
     * @param totalParticipants 실제 참가자 수 N (sorted.size()와 다를 수 있음 — 미제출자 포함)
     */
    public static <T> List<Ranked<T>> compute(
            List<T> sorted,
            ToDoubleFunction<T> scoreExtractor,
            int totalParticipants
    ) {
        List<Ranked<T>> result = new ArrayList<>(sorted.size());
        int currentRank = 1;
        int sameScoreCount = 0;
        Double prevScore = null;

        for (T entry : sorted) {
            double score = scoreExtractor.applyAsDouble(entry);
            if (prevScore != null && Double.compare(prevScore, score) == 0) {
                sameScoreCount++;
            } else {
                currentRank += sameScoreCount;
                sameScoreCount = 1;
            }
            double rankBasedScore = convert(currentRank, totalParticipants);
            result.add(new Ranked<>(entry, currentRank, rankBasedScore));
            prevScore = score;
        }
        return result;
    }

    public record Ranked<T>(T entry, int rank, double rankBasedScore) {}
}
