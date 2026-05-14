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
 *   - SpellCastingScoreService:        Redis 조회 (raw 데이터 반환)
 *   - SpellCastingLeaderboardAssembler: raw + 닉네임 조인 + 공동순위 계산 → DTO
 *
 * [구조]
 *   - top: 상위 N등 — 자기 자신 포함 가능, isMe로 표시
 *   - myRow: 자기가 top 밖일 때만 별도 (top에 이미 있으면 null)
 *
 * [공동순위 규칙]
 *   top 안의 entries는 점수 동일 → 같은 순위, 다음은 건너뛰기 (1, 2, 2, 4).
 *   myRow.rank는 ZSET ordinal 기반 (myRank0+1) — 외부 row라 top과 연속성이 없어 ordinal로 충분.
 */
@Component
@RequiredArgsConstructor
public class SpellCastingLeaderboardAssembler {

    private final SpellCastingScoreService scoreService;

    public LeaderboardSnapshot assemble(
            String sessionId,
            String viewerId,
            SpellCastingScoreService.TopAndMyRow raw
    ) {
        if (raw.totalPlayers() == 0) {
            return new LeaderboardSnapshot(
                    List.of(), null, 0, 0, System.currentTimeMillis()
            );
        }

        Set<String> needed = new HashSet<>();
        raw.top().forEach(t -> needed.add(t.getValue()));
        if (raw.myRow() != null) needed.add(raw.myRow().getValue());

        Map<String, String> nicknames = scoreService.getNicknames(sessionId, needed);

        List<RankEntry> topEntries = buildTopEntries(raw.top(), nicknames, viewerId);

        RankEntry myRowEntry = null;
        if (raw.myRow() != null) {
            String uid = raw.myRow().getValue();
            double score = raw.myRow().getScore() == null ? 0.0 : raw.myRow().getScore();
            myRowEntry = new RankEntry(
                    uid,
                    nicknames.getOrDefault(uid, "익명"),
                    (int) score,
                    raw.myRank(),
                    true
            );
        }

        return new LeaderboardSnapshot(
                topEntries,
                myRowEntry,
                raw.myRank(),
                raw.totalPlayers(),
                System.currentTimeMillis()
        );
    }

    /**
     * top 리스트의 RankEntry 변환 — 공동순위(점수 동일 → 같은 rank, 다음은 건너뛰기) 적용.
     */
    private List<RankEntry> buildTopEntries(
            List<ZSetOperations.TypedTuple<String>> top,
            Map<String, String> nicknames,
            String viewerId
    ) {
        List<RankEntry> entries = new ArrayList<>(top.size());

        int currentRank = 1;
        Double prevScore = null;
        int sameScoreCount = 0;

        for (ZSetOperations.TypedTuple<String> tuple : top) {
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
