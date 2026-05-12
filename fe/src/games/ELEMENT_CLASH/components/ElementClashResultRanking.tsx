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
  /**
   * BE PRIVATE 페이로드 최상위 rank/score로 만든 본인 요약.
   * participants(top N)에 본인이 없을 때 본인 행을 그리기 위한 fallback.
   */
  mySummary?: { nickname: string; rank: number; score: number } | null;
  /**
   * BE ELEMENT_FINAL_RANKING 도착 여부.
   * false면 "최종 집계 중..." 대기 UI를 보여주고 카운트다운을 시작하지 않는다.
   * true가 되는 순간부터 durationMs(7s) 카운트다운 시작 → BE의 7s grace와 정렬.
   */
  isFinal: boolean;
  durationMs?: number;
  onComplete: () => void;
}

const TOP_COUNT = 5;

export default function ElementClashResultRanking({
  participants,
  myNickname,
  mySummary,
  isFinal,
  durationMs = 7000,
  onComplete,
}: Props) {
  const [secondsLeft, setSecondsLeft] = useState(Math.ceil(durationMs / 1000));

  useEffect(() => {
    if (!isFinal) return;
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
  }, [isFinal, durationMs, onComplete]);

  const meInList = participants.find((p) => p.nickname === myNickname);
  const me: RankingParticipant | undefined =
    meInList ??
    (mySummary
      ? { userId: -1, nickname: mySummary.nickname, rank: mySummary.rank, score: mySummary.score }
      : undefined);
  const myRank = me?.rank ?? 0;
  const meInTop = myRank > 0 && myRank <= TOP_COUNT;
  const topList = participants.slice(0, meInTop || me === undefined ? TOP_COUNT : TOP_COUNT - 1);
  const showSelfRow = !meInTop && me !== undefined;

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
            {isFinal ? `${secondsLeft}초 후 다음 게임` : "최종 집계 중…"}
          </span>
        </div>

        {!isFinal ? (
          <div className="flex items-center justify-center py-12 text-amber-100/70">
            <span className="text-sm tracking-wide">
              다른 플레이어를 기다리는 중…
            </span>
          </div>
        ) : (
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
        )}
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
