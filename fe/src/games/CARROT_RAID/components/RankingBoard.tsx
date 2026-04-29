import { memo } from "react";

import type { RankingBoardState } from "../types/game";

function RankingBoardComponent({ ranking }: { ranking: RankingBoardState }) {
  const isCurrentUserTopThree =
    (ranking.myEntry?.rank ?? Number.POSITIVE_INFINITY) <= 3;
  const isCurrentUserTopFive =
    (ranking.myEntry?.rank ?? Number.POSITIVE_INFINITY) <= 5;

  return (
    <div className="flex flex-col gap-3 rounded-[28px] border-2 border-[#ffe6ba]/15 bg-[linear-gradient(180deg,rgba(120,72,23,0.88),rgba(76,45,14,0.9))] px-3 pb-4 pt-4 text-[#fff4cf]">
      <div className="flex items-center justify-between gap-3">
        <p className="m-0 text-[0.72rem] tracking-[0.14em] text-[#ffd87c]/85">
          실시간 랭킹
        </p>
        <span
          className={[
            "rounded-full px-2 py-1 text-[0.62rem] tracking-[0.14em]",
            ranking.isLive
              ? "bg-[#fff1cf]/18 text-[#fff1cf]"
              : "bg-white/10 text-[#ffe3b4]/82",
          ].join(" ")}
        >
          {ranking.isLive ? "" : "예시"}
        </span>
      </div>

      <div className="flex items-end justify-between gap-2.5 rounded-[18px] border border-[#ffebc4]/15 bg-white/10 px-2.5 py-[10px]">
        <span className="text-[0.78rem] text-[#ffeecf]/80">내 순위</span>
        <strong
          className={[
            "text-[1.45rem]",
            isCurrentUserTopThree
              ? "text-[#fff0dd]"
              : isCurrentUserTopFive
                ? "text-[#d9fff0]"
                : "text-[#fff9d9]",
          ].join(" ")}
          style={{
            textShadow: isCurrentUserTopThree
              ? "-2px 0 0 rgba(176,82,56,0.94), 0 2px 0 rgba(176,82,56,0.94), 0 8px 18px rgba(98,34,30,0.24)"
              : isCurrentUserTopFive
                ? "-2px 0 0 rgba(20,88,60,0.92), 0 2px 0 rgba(20,88,60,0.92), 0 8px 18px rgba(10,44,31,0.2)"
                : "-2px 0 0 rgba(106,60,20,0.9), 0 2px 0 rgba(106,60,20,0.9)",
          }}
        >
          #{ranking.myEntry?.rank ?? "-"}
        </strong>
      </div>

      <ol className="m-0 grid list-none gap-1.5 p-0">
        {ranking.displayedEntries.map((entry) => (
          <li
            key={entry.id}
            className={[
              "grid grid-cols-[28px_minmax(0,1fr)_auto] items-center gap-2 rounded-[14px] px-2 py-2",
              entry.isCurrentUser
                ? isCurrentUserTopThree
                  ? "bg-[linear-gradient(180deg,rgba(255,226,196,0.98),rgba(255,150,123,0.98))] text-[#71311f]"
                  : isCurrentUserTopFive
                    ? "bg-[linear-gradient(180deg,rgba(165,255,214,0.94),rgba(91,228,183,0.96))] text-[#0f5138]"
                    : "bg-[linear-gradient(180deg,rgba(255,196,94,0.9),rgba(255,143,76,0.92))] text-[#5e2f0e]"
                : "bg-white/10 text-[#fff4cf]",
            ].join(" ")}
          >
            <span
              className={[
                "inline-grid h-6 w-6 place-items-center rounded-full text-[0.72rem]",
                entry.isCurrentUser
                  ? isCurrentUserTopThree
                    ? "bg-[#fff3ef]/82 text-[#944136]"
                    : isCurrentUserTopFive
                      ? "bg-[#effff6]/72 text-[#17573d]"
                      : "bg-[#fff8df]/60"
                  : "bg-white/15",
              ].join(" ")}
            >
              {entry.rank}
            </span>
            <span className="min-w-0 truncate text-[0.84rem]">
              {entry.name}
            </span>
            <strong className="text-[0.82rem]">{entry.score}</strong>
          </li>
        ))}
      </ol>
    </div>
  );
}

export const RankingBoard = memo(
  RankingBoardComponent,
  (prevProps, nextProps) => prevProps.ranking === nextProps.ranking,
);
