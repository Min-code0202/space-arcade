package com.ssafy.be.domain.wordmemory.service;

import com.ssafy.be.domain.wordmemory.dto.outbound.LeaderboardSnapshot;
import com.ssafy.be.domain.wordmemory.dto.outbound.LeaderboardSnapshot.RankEntry;
import lombok.RequiredArgsConstructor;
import org.springframework.data.redis.core.ZSetOperations;
import org.springframework.stereotype.Component;

import java.util.*;

/**
 * 랭킹 데이터 조립기.
 *
 * [책임 분리]
 *   - WordMemoryScoreService: Redis 조회 전담 (raw 데이터 반환)
 *   - LeaderboardAssembler:   raw 데이터 + 닉네임 조인 + 공동순위 계산 → DTO
 *
 * [공동 순위 규칙]
 *   점수 내림차순 정렬 후, 같은 점수는 같은 순위.
 *   다음 순위는 "건너뛰기" 방식 (1, 2, 3, 3, 5 - 4위 없음)
 *   이게 README에 명시된 점수 규칙과 일치.
 */
@Component
@RequiredArgsConstructor
public class LeaderboardAssembler {

    private final WordMemoryScoreService scoreService;

    /**
     * @param sessionId 세션
     * @param viewerId  조회하는 유저 (isMe 플래그 세팅용)
     * @param raw       scoreService가 조회한 raw 데이터
     */
    public LeaderboardSnapshot assemble(
            String sessionId,
            String viewerId,
            WordMemoryScoreService.NeighborhoodRanking raw
    ) {
        if (raw.totalPlayers() == 0) {
            return new LeaderboardSnapshot(
                    null, List.of(), 0, 0, System.currentTimeMillis()
            );
        }

        // 닉네임 조회에 필요한 userId 수집
        Set<String> needed = new HashSet<>();
        if (raw.leader() != null) needed.add(raw.leader().getValue());
        raw.neighbors().forEach(t -> needed.add(t.getValue()));

        Map<String, String> nicknames = scoreService.getNicknames(sessionId, needed);

        // neighbors의 공동 순위 계산
        //   startRank0Based부터 시작하되, 연속된 동점은 같은 순위로
        List<RankEntry> neighborEntries = buildNeighborEntries(
                raw.neighbors(), raw.startRank0Based(), nicknames, viewerId
        );

        // leader 엔트리 (항상 1등)
        RankEntry leaderEntry = null;
        if (raw.leader() != null) {
            String uid = raw.leader().getValue();
            leaderEntry = new RankEntry(
                    uid,
                    nicknames.getOrDefault(uid, "익명"),
                    raw.leader().getScore() == null ? 0 : raw.leader().getScore().intValue(),
                    1,
                    uid.equals(viewerId)
            );
        }

        return new LeaderboardSnapshot(
                leaderEntry,
                neighborEntries,
                raw.myRank(),
                raw.totalPlayers(),
                System.currentTimeMillis()
        );
    }

    /**
     * 공동 순위 규칙에 따라 이웃 랭킹 엔트리를 만든다.
     *
     * 예) 전체 10명 중 내 0-base 랭크가 3이고, range=2면 startRank0Based=1부터 조회
     *     점수: [12, 11, 9, 9, 6]
     *     순위: [  2,  3, 4, 4, 6]  ← 4위 두 명이라 5위는 건너뜀
     *
     * [주의]
     *   ZSET 내림차순 조회라 neighbors는 이미 점수 내림차순 정렬된 상태.
     *   startRank0Based 이전의 "동점자 수"는 모르므로, Redis에서 별도 계산이 필요할 수도.
     *   → 성능상 부담되면 "approximate rank"로 타협 가능 (start + index)
     *
     *   현재 구현: startRank0Based 시점의 점수를 기준점으로 잡고,
     *             neighbors 내부에서만 정확한 공동순위 계산.
     *             시작 위치의 순위는 "startRank0Based + 1"로 가정 (approximate).
     */
    private List<RankEntry> buildNeighborEntries(
            List<ZSetOperations.TypedTuple<String>> neighbors,
            long startRank0Based,
            Map<String, String> nicknames,
            String viewerId
    ) {
        List<RankEntry> entries = new ArrayList<>(neighbors.size());

        int currentRank = (int) (startRank0Based + 1);  // 1-base
        Double prevScore = null;
        int sameScoreCount = 0;

        for (int i = 0; i < neighbors.size(); i++) {
            ZSetOperations.TypedTuple<String> tuple = neighbors.get(i);
            String uid = tuple.getValue();
            double score = tuple.getScore() == null ? 0.0 : tuple.getScore();

            // 공동 순위 처리: 이전과 같은 점수면 같은 순위 유지
            if (prevScore != null && Double.compare(prevScore, score) == 0) {
                sameScoreCount++;
                // currentRank 그대로 사용
            } else {
                // 점수가 떨어졌으니 건너뛴 자리만큼 rank 증가
                currentRank += sameScoreCount;
                sameScoreCount = 1;
            }

            entries.add(new RankEntry(
                    uid,
                    nicknames.getOrDefault(uid, "익명"),
                    (int) score,
                    currentRank,
                    uid.equals(viewerId)
            ));

            prevScore = score;
        }

        return entries;
    }
}