import { useMemo } from "react";
import { RIVALS } from "../data/rivals";

export type RankingEntry = {
  name: string;
  score: number;
  isMe: boolean;
};

export type RankingResult = {
  entries: RankingEntry[];
  top3: RankingEntry[];
  myRank: number;
  myScore: number;
};

export function useRanking(myScore: number, myName = "나"): RankingResult {
  return useMemo(() => {
    const combined: RankingEntry[] = [
      ...RIVALS.map((rival) => ({ ...rival, isMe: false })),
      { name: myName, score: myScore, isMe: true }
    ];

    const entries = combined.sort((a, b) => b.score - a.score);
    const top3 = entries.slice(0, 3);
    const myRank = entries.findIndex((entry) => entry.isMe) + 1;

    return { entries, top3, myRank, myScore };
  }, [myScore, myName]);
}
