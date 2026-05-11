import { useEffect, useState } from "react";

// 공용 MinigameResultRanking을 ELEMENT_CLASH 자연 톤(우드/amber)으로 fork.
// 컬러만 다르고 구조/동작은 동일. 7초 후 onComplete 호출.

export type RankingParticipant = {
  userId: number;
  nickname: string;
  score: number;
  rank: number;
};

interface Props {
  participants: RankingParticipant[];
  myNickname: string;
  durationMs?: number;
  onComplete: () => void;
}

export default function ElementClashResultRanking({
  participants,
  myNickname,
  durationMs = 7000,
  onComplete,
}: Props) {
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
    <div className="absolute inset-0 z-[100] flex items-center justify-center bg-black/80 backdrop-blur-sm">
      <div
        className="w-[480px] max-w-[92%] rounded-2xl p-7"
        style={{
          background:
            "linear-gradient(135deg, #3e2723 0%, #5d4037 100%)",
          border: "2px solid rgba(251,191,36,0.5)",
          boxShadow:
            "inset 0 1px 0 rgba(255,255,255,0.12), 0 24px 64px rgba(92,51,23,0.55), 0 0 60px rgba(251,191,36,0.2)",
        }}
      >
        <div className="mb-5 flex items-baseline justify-between">
          <h2
            className="text-2xl font-bold tracking-wider"
            style={{ color: "#fde047" }}
          >
            최종 순위
          </h2>
          <span className="text-xs tabular-nums text-amber-100/55">
            {secondsLeft}초 후 다음 게임
          </span>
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
              <div className="my-1.5 flex items-center gap-3 text-[11px] tracking-widest text-amber-100/30">
                <div className="h-px flex-1 bg-amber-300/15" />
                <span>...</span>
                <div className="h-px flex-1 bg-amber-300/15" />
              </div>
              <RankingRow participant={me} isMe />
            </>
          )}
        </div>
      </div>
    </div>
  );
}

function rankColorClass(rank: number): string {
  if (rank === 1) return "text-yellow-300";
  if (rank === 2) return "text-slate-200";
  if (rank === 3) return "text-orange-300";
  return "text-amber-100/60";
}

function RankingRow({
  participant,
  isMe,
}: {
  participant: RankingParticipant;
  isMe: boolean;
}) {
  return (
    <div
      className="flex items-center justify-between gap-3 rounded-xl px-4 py-3 transition"
      style={
        isMe
          ? {
              background: "rgba(251,191,36,0.22)",
              border: "1px solid rgba(251,191,36,0.7)",
              color: "#ffffff",
              boxShadow: "inset 0 0 0 1px rgba(251,191,36,0.35)",
            }
          : {
              background: "rgba(255,255,255,0.05)",
              border: "1px solid rgba(255,255,255,0.1)",
              color: "rgba(255,255,255,0.85)",
            }
      }
    >
      <div className="flex min-w-0 items-center gap-3">
        <span
          className={`w-8 text-center text-lg font-bold tabular-nums ${rankColorClass(
            participant.rank,
          )}`}
        >
          {participant.rank}
        </span>
        <span className="truncate text-lg tracking-wide">
          {participant.nickname || "—"}
        </span>
      </div>
      <span className="text-lg font-semibold tabular-nums">
        {participant.score.toLocaleString()}
      </span>
    </div>
  );
}
