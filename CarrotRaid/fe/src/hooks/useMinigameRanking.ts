import { useCallback, useEffect, useRef, useState } from "react";

import type {
  MinigameSocketIncomingMessage,
  MinigameSocketTransport,
  RankingBoardState,
  RankingEntry,
} from "../types/game";

const SCORE_SYNC_INTERVAL_MS = 150;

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

function normalizeIncomingRanking(
  message: MinigameSocketIncomingMessage,
  nickname: string,
): RankingBoardState {
  const entries: RankingEntry[] = message.payload.participants.map(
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
    (message.payload.rank
      ? {
          id: "me",
          name: nickname,
          score: Number.parseInt(message.payload.score, 10) || 0,
          rank: Number.parseInt(message.payload.rank, 10) || entries.length + 1,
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
  combo,
  nickname = "Me",
  transport,
}: {
  currentScore: number;
  combo: number;
  nickname?: string;
  transport?: MinigameSocketTransport | null;
}) {
  const [liveRanking, setLiveRanking] = useState<RankingBoardState | null>(null);
  const transportRef = useRef<MinigameSocketTransport | null>(transport ?? null);
  const latestPayloadRef = useRef<{ score: number; combo: number }>({
    score: currentScore,
    combo,
  });
  const syncTimerRef = useRef<number | null>(null);

  useEffect(() => {
    transportRef.current = transport ?? null;
  }, [transport]);

  const flushScoreUpdate = useCallback(() => {
    syncTimerRef.current = null;

    const activeTransport = transportRef.current;
    if (!activeTransport) {
      return;
    }

    activeTransport.send({
      type: "SCORE_UPDATE_MINIGAME",
      payload: {
        score: latestPayloadRef.current.score,
        combo: latestPayloadRef.current.combo,
        sentAt: new Date().toISOString(),
      },
    });
  }, []);

  useEffect(() => {
    latestPayloadRef.current = {
      score: currentScore,
      combo,
    };

    if (!transportRef.current || syncTimerRef.current !== null) {
      return;
    }

    syncTimerRef.current = window.setTimeout(
      flushScoreUpdate,
      SCORE_SYNC_INTERVAL_MS,
    );
  }, [combo, currentScore, flushScoreUpdate]);

  useEffect(() => {
    return () => {
      if (syncTimerRef.current !== null) {
        window.clearTimeout(syncTimerRef.current);
      }
    };
  }, []);

  const handleSocketMessage = useCallback(
    (message: MinigameSocketIncomingMessage) => {
      setLiveRanking(normalizeIncomingRanking(message, nickname));
    },
    [nickname],
  );

  const resetLiveRanking = useCallback(() => {
    setLiveRanking(null);
  }, []);

  return {
    ranking: liveRanking ?? buildPreviewRanking(currentScore, nickname),
    handleSocketMessage,
    flushScoreUpdate,
    resetLiveRanking,
  };
}
