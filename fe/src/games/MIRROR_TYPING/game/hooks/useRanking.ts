import { useMemo } from "react";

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

export type LiveParticipant = {
  userId: number;
  nickname: string;
  score: number;
  rank: number;
};

/**
 * 실시간 ranking. 서버가 MIRROR_SCORE_UPDATE로 broadcast한 참가자 목록을 받아
 * 본인은 로컬 score로 덮어(서버 지연 보정) 정렬한다.
 */
export function useRanking(
  myScore: number,
  myName: string,
  liveParticipants: LiveParticipant[]
): RankingResult {
  return useMemo(() => {
    const myKey = (myName ?? "").trim();
    const others = liveParticipants
      .filter((p) => p.nickname !== myKey)
      .map<RankingEntry>((p) => ({ name: p.nickname, score: p.score, isMe: false }));
    const me: RankingEntry = { name: myKey || "나", score: myScore, isMe: true };
    const entries = [...others, me].sort((a, b) => b.score - a.score);
    const top3 = entries.slice(0, 3);
    const myRank = entries.findIndex((entry) => entry.isMe) + 1;

    return { entries, top3, myRank, myScore };
  }, [myScore, myName, liveParticipants]);
}
