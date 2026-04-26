import { useMemo } from 'react';

// 소켓 랭킹이 아직 안 붙었을 때 보여주는 더미 데이터 — "예시" 뱃지로 구분.
const RANKING_PREVIEW = [
  { id: 'rank-1',  name: '육각왕',     score: 980 },
  { id: 'rank-2',  name: '회피장인',   score: 870 },
  { id: 'rank-3',  name: '벽뚫기마스터', score: 760 },
  { id: 'rank-4',  name: '콤보헌터',   score: 640 },
  { id: 'rank-5',  name: '대시광',     score: 520 },
  { id: 'rank-6',  name: '퍼펙트런',   score: 420 },
  { id: 'rank-7',  name: '소용돌이',   score: 320 },
  { id: 'rank-8',  name: '나선춤',     score: 240 },
  { id: 'rank-9',  name: '은하방랑자', score: 160 },
  { id: 'rank-10', name: '성운',       score:  80 },
];

function buildPreviewRanking(currentScore, nickname) {
  const entries = [
    ...RANKING_PREVIEW,
    { id: 'me', name: nickname, score: currentScore },
  ]
    .sort((l, r) => r.score - l.score)
    .map((e, i) => ({ ...e, rank: i + 1, isCurrentUser: e.id === 'me' }));

  const myEntry = entries.find((e) => e.isCurrentUser) ?? null;
  const displayedEntries = !myEntry || myEntry.rank <= 5
    ? entries.slice(0, 5)
    : [...entries.slice(0, 5), myEntry];

  return { entries, displayedEntries, myEntry, isLive: false };
}

function buildLiveRanking(payload, nickname) {
  const entries = (payload.participants ?? []).map((p, i) => ({
    id:            `${p.nickname}-${p.rank}-${i}`,
    name:          p.nickname,
    score:         p.score,
    rank:          Number.parseInt(p.rank, 10) || i + 1,
    isCurrentUser: p.nickname === nickname,
  }));

  const myEntry =
    entries.find((e) => e.isCurrentUser) ??
    (payload.rank
      ? {
          id:            'me',
          name:          nickname,
          score:         Number.parseInt(payload.score, 10) || 0,
          rank:          Number.parseInt(payload.rank, 10) || entries.length + 1,
          isCurrentUser: true,
        }
      : null);

  const displayedEntries = !myEntry || myEntry.rank <= 5
    ? entries.slice(0, 5)
    : [...entries.slice(0, 5), myEntry];

  return { entries, displayedEntries, myEntry, isLive: true };
}

export function useMinigameRanking({ currentScore, nickname = 'Me', liveRanking, finalRanking }) {
  const ranking = useMemo(() => {
    if (finalRanking) return buildLiveRanking(finalRanking, nickname);
    if (liveRanking)  return buildLiveRanking(liveRanking,  nickname);
    return buildPreviewRanking(currentScore, nickname);
  }, [currentScore, finalRanking, liveRanking, nickname]);

  return { ranking };
}
