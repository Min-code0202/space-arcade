import { useMemo } from "react";

const RANKING_PREVIEW = import.meta.env.DEV
  ? [
      { id: "rank-1", name: "질주왕", score: 960 },
      { id: "rank-2", name: "장애물파괴자", score: 850 },
      { id: "rank-3", name: "점프마스터", score: 740 },
      { id: "rank-4", name: "플립러너", score: 620 },
      { id: "rank-5", name: "코인헌터", score: 510 },
      { id: "rank-6", name: "퍼펙트런", score: 420 },
      { id: "rank-7", name: "반중력러", score: 320 },
      { id: "rank-8", name: "스파이크", score: 240 },
      { id: "rank-9", name: "도약자", score: 160 },
      { id: "rank-10", name: "나선", score: 80 },
    ]
  : [];

function buildPreviewRanking(currentScore, nickname) {
  const entries = [
    ...RANKING_PREVIEW,
    { id: "me", name: nickname, score: currentScore },
  ]
    .sort((l, r) => r.score - l.score)
    .map((e, i) => ({ ...e, rank: i + 1, isCurrentUser: e.id === "me" }));

  const myEntry = entries.find((e) => e.isCurrentUser) ?? null;
  // TOP 5 + 본인 (본인이 6등 이상일 때만 별도 row 추가) — 100명 방에서 스크롤 부담 없게.
  const displayedEntries =
    !myEntry || myEntry.rank <= 5
      ? entries.slice(0, 5)
      : [...entries.slice(0, 5), myEntry];

  return { entries, displayedEntries, myEntry, isLive: false };
}

function buildLiveRanking(payload, nickname) {
  const entries = (payload.participants ?? []).map((p, i) => ({
    id: `${p.nickname}-${p.rank}-${i}`,
    name: p.nickname,
    score: p.score,
    rank: Number.parseInt(p.rank, 10) || i + 1,
    isCurrentUser: p.nickname === nickname,
  }));

  const myEntry =
    entries.find((e) => e.isCurrentUser) ??
    (payload.rank
      ? {
          id: "me",
          name: nickname,
          score: Number.parseInt(payload.score, 10) || 0,
          rank: Number.parseInt(payload.rank, 10) || entries.length + 1,
          isCurrentUser: true,
        }
      : null);

  // TOP 5 + 본인 (본인이 6등 이상일 때만 별도 row 추가) — 100명 방에서 스크롤 부담 없게.
  const displayedEntries =
    !myEntry || myEntry.rank <= 5
      ? entries.slice(0, 5)
      : [...entries.slice(0, 5), myEntry];

  return { entries, displayedEntries, myEntry, isLive: true };
}

export function useMinigameRanking({
  currentScore,
  nickname = "Me",
  liveRanking,
}) {
  const ranking = useMemo(() => {
    if (liveRanking) return buildLiveRanking(liveRanking, nickname);
    return buildPreviewRanking(currentScore, nickname);
  }, [currentScore, liveRanking, nickname]);

  return { ranking };
}
