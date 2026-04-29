package com.ssafy.be.domain.spellcasting.service;

import com.ssafy.be.domain.spellcasting.dto.outbound.LeaderboardSnapshot;
import com.ssafy.be.domain.spellcasting.dto.outbound.LeaderboardSnapshot.RankEntry;
import lombok.RequiredArgsConstructor;
import org.springframework.data.redis.core.ZSetOperations;
import org.springframework.stereotype.Component;

import java.util.ArrayList;
import java.util.HashSet;
import java.util.List;
import java.util.Map;
import java.util.Set;

/**
 * SPELL_CASTING 라이브 랭킹 조립기.
 *
 * 책임 분리:
 *   - SpellCastingScoreService: Redis 조회 (raw 데이터 반환)
 *   - SpellCastingLeaderboardAssembler:      raw + 닉네임 조인 + 공동순위 계산 → DTO
 *
 * 공동순위 규칙: 점수 동일 → 같은 순위, 다음은 건너뛰기 (1, 2, 3, 3, 5).
 * WordMemory의 LeaderboardAssembler와 동일 로직.
 */
@Component
@RequiredArgsConstructor
public class SpellCastingLeaderboardAssembler {

    private final SpellCastingScoreService scoreService;

    public LeaderboardSnapshot assemble(
            String sessionId,
            String viewerId,
            SpellCastingScoreService.NeighborhoodRanking raw
    ) {
        if (raw.totalPlayers() == 0) {
            return new LeaderboardSnapshot(
                    null, List.of(), 0, 0, System.currentTimeMillis()
            );
        }

        Set<String> needed = new HashSet<>();
        if (raw.leader() != null) needed.add(raw.leader().getValue());
        raw.neighbors().forEach(t -> needed.add(t.getValue()));

        Map<String, String> nicknames = scoreService.getNicknames(sessionId, needed);

        List<RankEntry> neighborEntries = buildNeighborEntries(
                raw.neighbors(), raw.startRank0Based(), nicknames, viewerId
        );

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

    private List<RankEntry> buildNeighborEntries(
            List<ZSetOperations.TypedTuple<String>> neighbors,
            long startRank0Based,
            Map<String, String> nicknames,
            String viewerId
    ) {
        List<RankEntry> entries = new ArrayList<>(neighbors.size());

        int currentRank = (int) (startRank0Based + 1);
        Double prevScore = null;
        int sameScoreCount = 0;

        for (int i = 0; i < neighbors.size(); i++) {
            ZSetOperations.TypedTuple<String> tuple = neighbors.get(i);
            String uid = tuple.getValue();
            double score = tuple.getScore() == null ? 0.0 : tuple.getScore();

            if (prevScore != null && Double.compare(prevScore, score) == 0) {
                sameScoreCount++;
            } else {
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
