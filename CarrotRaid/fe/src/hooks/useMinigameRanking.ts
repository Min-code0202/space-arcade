import { useMemo } from "react";

import type {
  RankMinigamePayload,
  RankUpdateMinigamePayload,
} from "../socket/types";
import type { RankingBoardState, RankingEntry } from "../types/game";

const RANKING_PREVIEW = [
  { id: "rank-1", name: "당근헌터", score: 910 },
  { id: "rank-2", name: "토끼킬러", score: 900 },
  { id: "rank-3", name: "스피드망치", score: 720 },
  { id: "rank-4", name: "여우싫어", score: 610 },
  { id: "rank-5", name: "당근지킴이", score: 500 },
  { id: "rank-6", name: "토끼퇴치", score: 400 },
  { id: "rank-7", name: "두더지왕", score: 300 },
  { id: "rank-8", name: "망치장인", score: 200 },
  { id: "rank-9", name: "카롯러버", score: 100 },
  { id: "rank-10", name: "토순이", score: 50 },
] as const;

function buildPreviewRanking(
  currentScore: number,
  nickname: string,
): RankingBoardState {
  const entries: RankingEntry[] = [
    ...RANKING_PREVIEW,
    { id: "me", name: nickname, score: currentScore },
  ]
    .sort((left, right) => right.score - left.score)
    .map((entry, index) => ({
      ...entry,
      rank: index + 1,
      isCurrentUser: entry.id === "me",
    }));

  const myEntry = entries.find((entry) => entry.isCurrentUser) ?? null;
  const displayedEntries =
    !myEntry || myEntry.rank <= 5
      ? entries.slice(0, 5)
      : [...entries.slice(0, 5), myEntry];

  return {
    entries,
    displayedEntries,
    myEntry,
    isLive: false,
  };
}

function buildLiveRanking(
  payload: RankUpdateMinigamePayload | RankMinigamePayload,
  nickname: string,
): RankingBoardState {
  const entries: RankingEntry[] = payload.participants.map(
    (participant, index) => ({
      id: `${participant.nickname}-${participant.rank}-${index}`,
      name: participant.nickname,
      score: participant.score,
      rank: Number.parseInt(participant.rank, 10) || index + 1,
      isCurrentUser: participant.nickname === nickname,
    }),
  );

  const myEntry =
    entries.find((entry) => entry.isCurrentUser) ??
    (payload.rank
      ? {
          id: "me",
          name: nickname,
          score: Number.parseInt(payload.score, 10) || 0,
          rank: Number.parseInt(payload.rank, 10) || entries.length + 1,
          isCurrentUser: true,
        }
      : null);

  const displayedEntries =
    !myEntry || myEntry.rank <= 5
      ? entries.slice(0, 5)
      : [...entries.slice(0, 5), myEntry];

  return {
    entries,
    displayedEntries,
    myEntry,
    isLive: true,
  };
}

export function useMinigameRanking({
  currentScore,
  nickname = "Me",
  liveRanking,
  finalRanking,
}: {
  currentScore: number;
  nickname?: string;
  liveRanking: RankUpdateMinigamePayload | null;
  finalRanking: RankMinigamePayload | null;
}) {
  const ranking = useMemo<RankingBoardState>(() => {
    if (finalRanking) {
      return buildLiveRanking(finalRanking, nickname);
    }
    if (liveRanking) {
      return buildLiveRanking(liveRanking, nickname);
    }
    return buildPreviewRanking(currentScore, nickname);
  }, [currentScore, finalRanking, liveRanking, nickname]);

  return { ranking };
}
