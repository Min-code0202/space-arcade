import { useEffect, useState } from "react";

export type RankingParticipant = {
  userId: number;
  nickname: string;
  score: number;
  rank: number;
};

interface MinigameResultRankingProps {
  participants: RankingParticipant[];
  myNickname: string;
  durationMs?: number;
  onComplete: () => void;
}

/**
 * 미니게임 종료 직후 7초간 노출되는 최종 순위 오버레이.
 * - 본인이 TOP 10 안: TOP 10 그대로 노출
 * - 본인이 TOP 10 밖: TOP 9 + 구분선 + 본인 행
 * - 본인 정보가 응답에 없으면 TOP 10만 노출 (점수 0이라 서버 zset에 미포함된 케이스)
 */
export default function MinigameResultRanking({
  participants,
  myNickname,
  durationMs = 7000,
  onComplete,
}: MinigameResultRankingProps) {
  const [secondsLeft, setSecondsLeft] = useState(Math.ceil(durationMs / 1000));

  useEffect(() => {
    const completedAt = Date.now() + durationMs;
    const tick = window.setInterval(() => {
      const remaining = Math.max(0, completedAt - Date.now());
      setSecondsLeft(Math.ceil(remaining / 1000));
    }, 250);
    const timer = window.setTimeout(() => {
      window.clearInterval(tick);
      onComplete();
    }, durationMs);
    return () => {
      window.clearInterval(tick);
      window.clearTimeout(timer);
    };
  }, [durationMs, onComplete]);

  const me = participants.find((p) => p.nickname === myNickname);
  const myRank = me?.rank ?? 0;
  const meInTop10 = myRank > 0 && myRank <= 10;
  const topList = participants.slice(0, meInTop10 || myRank === 0 ? 10 : 9);
  const showSelfRow = !meInTop10 && me !== undefined;

  return (
    <div className="absolute inset-0 z-[100] flex items-center justify-center bg-black/85 backdrop-blur-sm">
      <div className="w-[480px] max-w-[92%] rounded-2xl border border-purple-500/40 bg-[#0e0820] p-7 shadow-[0_24px_64px_rgba(168,85,247,0.28)]">
        <div className="mb-5 flex items-baseline justify-between">
          <h2 className="text-2xl font-bold tracking-wider text-purple-300">최종 순위</h2>
          <span className="text-xs tabular-nums text-white/50">{secondsLeft}초 후 다음 게임</span>
        </div>

        <div className="flex flex-col gap-1.5">
          {topList.map((p) => (
            <RankingRow
              key={p.userId}
              participant={p}
              isMe={p.nickname === myNickname}
            />
          ))}
          {showSelfRow && me && (
            <>
              <div className="my-1.5 flex items-center gap-3 text-[11px] tracking-widest text-white/30">
                <div className="h-px flex-1 bg-white/10" />
                <span>...</span>
                <div className="h-px flex-1 bg-white/10" />
              </div>
              <RankingRow participant={me} isMe />
            </>
          )}
        </div>
      </div>
    </div>
  );
}

function RankingRow({
  participant,
  isMe,
}: {
  participant: RankingParticipant;
  isMe: boolean;
}) {
  const isTop1 = participant.rank === 1;
  const isTop2 = participant.rank === 2;
  const isTop3 = participant.rank === 3;
  const rankColor = isTop1
    ? "text-yellow-300"
    : isTop2
      ? "text-slate-200"
      : isTop3
        ? "text-orange-300"
        : "text-white/60";

  return (
    <div
      className={[
        "flex items-center justify-between gap-3 rounded-xl border px-4 py-2.5 transition",
        isMe
          ? "border-purple-400 bg-purple-600/30 text-white shadow-[inset_0_0_0_1px_rgba(168,85,247,0.4)]"
          : "border-white/10 bg-white/5 text-white/80",
      ].join(" ")}
    >
      <div className="flex min-w-0 items-center gap-3">
        <span className={`w-7 text-center text-sm font-bold tabular-nums ${rankColor}`}>
          {participant.rank}
        </span>
        <span className="truncate text-sm">{participant.nickname || "—"}</span>
      </div>
      <span className="text-sm font-semibold tabular-nums">
        {participant.score.toLocaleString()}
      </span>
    </div>
  );
}
