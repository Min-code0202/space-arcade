import { memo, useDeferredValue, useState } from "react";
import { SCORE_RULES, TOOLTIP_COPY } from "../config";
import type {
  PlumBlossomSlashResult,
  PlumBlossomSlashSnapshot,
  RankingParticipant,
} from "../types";

function formatTimeLeft(timeLeftMs: number) {
  const totalSeconds = Math.max(0, Math.ceil(timeLeftMs / 1000));
  const minutes = Math.floor(totalSeconds / 60);
  const seconds = totalSeconds % 60;
  return `${String(minutes).padStart(2, "0")}:${String(seconds).padStart(2, "0")}`;
}

function StatCard({
  label,
  value,
}: {
  label: string;
  value: string | number;
}) {
  return (
    <div className="flex flex-col gap-1 rounded-2xl bg-white/6 px-4 py-3.5">
      <span className="text-[0.82rem] text-rose-50/72">{label}</span>
      <strong className="text-[1.42rem] text-rose-50">{value}</strong>
    </div>
  );
}

export const PlumBlossomSlashHud = memo(
  function PlumBlossomSlashHud({
    snapshot,
  }: {
    snapshot: PlumBlossomSlashSnapshot;
  }) {
    return (
      <aside className="absolute right-4 top-[clamp(5.75rem,9vw,8.25rem)] z-20 grid min-w-[248px] grid-cols-2 gap-3 rounded-[22px] border border-white/20 bg-[rgba(18,10,18,0.5)] p-4 backdrop-blur-[14px]">
        <StatCard label="Time Left" value={formatTimeLeft(snapshot.timeLeftMs)} />
        <StatCard label="Current Score" value={snapshot.score} />
        <StatCard label="Best Score" value={snapshot.bestScore} />
        <StatCard label="Best Floor" value={`${snapshot.bestFloor}F`} />
      </aside>
    );
  },
  (prev, next) => {
    return (
      prev.snapshot.timeLeftMs === next.snapshot.timeLeftMs &&
      prev.snapshot.score === next.snapshot.score &&
      prev.snapshot.bestScore === next.snapshot.bestScore &&
      prev.snapshot.bestFloor === next.snapshot.bestFloor
    );
  },
);

function RankingRow({ participant }: { participant: RankingParticipant }) {
  return (
    <li
      className={[
        "grid grid-cols-[28px_1fr_auto] items-center gap-2.5 rounded-[14px] px-3 py-2.5",
        participant.isCurrentPlayer
          ? "bg-[linear-gradient(90deg,rgba(255,176,211,0.24),rgba(255,255,255,0.1))] shadow-[inset_0_0_0_1px_rgba(255,215,231,0.28)]"
          : "bg-white/6",
      ].join(" ")}
    >
      <span className="font-bold text-rose-50">{participant.rank}</span>
      <span className="text-rose-50/88">{participant.nickname}</span>
      <span className="font-bold text-rose-50">{participant.score}</span>
    </li>
  );
}

export const PlumBlossomSlashRanking = memo(
  function PlumBlossomSlashRanking({
    snapshot,
  }: {
    snapshot: PlumBlossomSlashSnapshot;
  }) {
    const rankingBoard = useDeferredValue(snapshot.rankingBoard);

    return (
      <aside className="absolute left-4 top-1/2 z-20 flex w-[262px] -translate-y-1/2 flex-col gap-3 rounded-[22px] border border-white/20 bg-[rgba(18,10,18,0.5)] p-4 backdrop-blur-[14px]">
        <div className="inline-flex items-center gap-2 text-[0.78rem] font-bold uppercase tracking-[0.18em] text-rose-200 before:h-px before:w-8 before:bg-current before:opacity-60 before:content-['']">
          Ranking
        </div>
        <p className="text-sm text-rose-50/74">Best run rank: {snapshot.rank}</p>
        <ol className="flex list-none flex-col gap-2 p-0">
          {rankingBoard.map((participant) => (
            <RankingRow
              key={`${participant.nickname}-${participant.rank}`}
              participant={participant}
            />
          ))}
        </ol>
      </aside>
    );
  },
  (prev, next) => {
    return (
      prev.snapshot.rank === next.snapshot.rank &&
      prev.snapshot.rankingBoard === next.snapshot.rankingBoard
    );
  },
);

export const PlumBlossomSlashInfo = memo(
  function PlumBlossomSlashInfo({
    snapshot,
  }: {
    snapshot: PlumBlossomSlashSnapshot;
  }) {
    const [hovered, setHovered] = useState(false);
    const isOpen = hovered || snapshot.tooltipForcedOpen;

    return (
      <div
        className="relative flex items-start gap-3"
        onPointerEnter={() => setHovered(true)}
        onPointerLeave={() => setHovered(false)}
      >
        <button
          className="h-10 w-10 rounded-full bg-[linear-gradient(180deg,rgba(255,222,234,0.26),rgba(255,184,215,0.12))] text-lg font-bold text-rose-50 shadow-[inset_0_0_0_1px_rgba(255,234,242,0.34)] transition-transform duration-150 hover:-translate-y-0.5"
          type="button"
          aria-label="Game info"
        >
          i
        </button>
        <div
          className={[
            "absolute right-0 top-[calc(100%+12px)] z-30 grid w-[min(420px,86vw)] gap-3 rounded-[20px] border border-white/20 bg-[rgba(18,10,18,0.9)] p-4 shadow-[0_24px_50px_rgba(12,8,13,0.42)] transition-all duration-150",
            isOpen
              ? "pointer-events-auto translate-y-0 opacity-100"
              : "pointer-events-none -translate-y-1.5 opacity-0",
            "max-[720px]:left-0 max-[720px]:right-auto",
          ].join(" ")}
        >
          <div className="inline-flex items-center gap-2 text-[0.78rem] font-bold uppercase tracking-[0.18em] text-rose-200 before:h-px before:w-8 before:bg-current before:opacity-60 before:content-['']">
            Rule
          </div>
          <p className="text-sm leading-6 text-rose-50/82">{TOOLTIP_COPY.intro}</p>
          <div className="grid grid-cols-[42px_1fr] items-center gap-3">
            <div className="relative h-[42px] w-[42px] rounded-2xl bg-white/8">
              <div className="absolute inset-y-2 left-[15px] w-3 rounded-full bg-[linear-gradient(180deg,#d9f09b,#6e9238)]" />
              <div className="absolute inset-y-[14px] left-[21px] w-px bg-[rgba(36,83,24,0.6)]" />
            </div>
            <div>
              <strong className="block text-sm text-rose-50">Stack Success</strong>
              <span className="block text-sm text-rose-50/75">+{SCORE_RULES.baseScore}</span>
            </div>
          </div>
          <div className="grid grid-cols-[42px_1fr] items-center gap-3">
            <div className="relative h-[42px] w-[42px] rounded-2xl bg-white/8">
              <div className="absolute left-[19px] top-[7px] h-7 w-1 rounded-full bg-[linear-gradient(180deg,rgba(255,255,255,0.5),white,rgba(255,166,208,0.4))]" />
              <div className="absolute bottom-[9px] left-[12px] h-[5px] w-[18px] rounded-full bg-[rgba(255,196,221,0.82)]" />
            </div>
            <div>
              <strong className="block text-sm text-rose-50">Accuracy Bonus</strong>
              <span className="block text-sm text-rose-50/75">
                Perfect +8 / Great +5 / Good +2
              </span>
            </div>
          </div>
          <div className="grid grid-cols-[42px_1fr] items-center gap-3">
            <div className="relative h-[42px] w-[42px] rounded-2xl bg-white/8">
              <div className="absolute inset-[10px] rounded-full bg-[radial-gradient(circle_at_35%_35%,rgba(255,255,255,0.95)_0_22%,transparent_24%),radial-gradient(circle_at_65%_35%,rgba(255,196,221,0.95)_0_22%,transparent_24%),radial-gradient(circle_at_35%_65%,rgba(255,196,221,0.95)_0_22%,transparent_24%),radial-gradient(circle_at_65%_65%,rgba(255,255,255,0.95)_0_22%,transparent_24%)]" />
              <div className="absolute inset-[17px] rounded-full bg-[#ffd26a]" />
            </div>
            <div>
              <strong className="block text-sm text-rose-50">Fail Condition</strong>
              <span className="block text-sm text-rose-50/75">{TOOLTIP_COPY.failure}</span>
            </div>
          </div>
          <p className="border-t border-white/15 pt-3 text-sm leading-6 text-rose-50/82">{TOOLTIP_COPY.detail}</p>
        </div>
      </div>
    );
  },
  (prev, next) => {
    return prev.snapshot.tooltipForcedOpen === next.snapshot.tooltipForcedOpen;
  },
);

export const PlumBlossomSlashOverlays = memo(
  function PlumBlossomSlashOverlays({
    snapshot,
    onRestart,
  }: {
    snapshot: PlumBlossomSlashSnapshot;
    onRestart: () => void;
  }) {
    return (
      <>
        {snapshot.status === "ready" ? (
          <div className="pointer-events-none absolute left-1/2 top-1/2 z-20 flex -translate-x-1/2 -translate-y-1/2 flex-col items-center gap-2 rounded-[28px] border border-white/20 bg-[rgba(17,10,17,0.52)] px-6 py-5 text-center backdrop-blur-[12px]">
            <span className="text-[0.84rem] uppercase tracking-[0.22em] text-rose-200">
              {snapshot.readyDisplay.title}
            </span>
            <strong className="text-[clamp(2.2rem,5vw,4.6rem)] font-semibold text-rose-50">
              {snapshot.readyDisplay.countdownText}
            </strong>
            <p className="m-0 text-sm text-rose-50/78 sm:text-base">
              {snapshot.readyDisplay.subtitle}
            </p>
          </div>
        ) : null}

        {snapshot.status === "gameOver" ? (
          <div className="pointer-events-none absolute left-1/2 top-1/2 z-20 flex -translate-x-1/2 -translate-y-1/2 flex-col items-center gap-1 rounded-[24px] border border-white/15 bg-[rgba(17,10,17,0.56)] px-5 py-4 text-center backdrop-blur-[12px]">
            <strong className="text-lg text-rose-50">Attempt Failed</strong>
            <span className="text-sm text-rose-50/76">Resetting stance for the next run...</span>
          </div>
        ) : null}

        {snapshot.centerBanner ? (
          <div className="pointer-events-none absolute left-1/2 top-[12%] z-20 flex -translate-x-1/2 flex-col gap-1 rounded-full border border-white/15 bg-[rgba(18,10,18,0.72)] px-5 py-3 text-center shadow-[0_12px_22px_rgba(12,8,13,0.24)] backdrop-blur-sm">
            <strong className="text-[1.08rem] text-rose-50">
              {snapshot.centerBanner.title}
            </strong>
            {snapshot.centerBanner.subtitle ? (
              <span className="text-[0.88rem] text-rose-50/70">
                {snapshot.centerBanner.subtitle}
              </span>
            ) : null}
          </div>
        ) : null}

        {snapshot.status === "result" && snapshot.result ? (
          <PlumBlossomSlashResultCard
            result={snapshot.result}
            onRestart={onRestart}
          />
        ) : null}
      </>
    );
  },
  (prev, next) => {
    return (
      prev.onRestart === next.onRestart &&
      prev.snapshot.status === next.snapshot.status &&
      prev.snapshot.centerBanner === next.snapshot.centerBanner &&
      prev.snapshot.result === next.snapshot.result &&
      prev.snapshot.readyDisplay.countdownText ===
        next.snapshot.readyDisplay.countdownText &&
      prev.snapshot.readyDisplay.title === next.snapshot.readyDisplay.title &&
      prev.snapshot.readyDisplay.subtitle ===
        next.snapshot.readyDisplay.subtitle
    );
  },
);

function PlumBlossomSlashResultCard({
  result,
  onRestart,
}: {
  result: PlumBlossomSlashResult;
  onRestart: () => void;
}) {
  return (
    <div className="absolute left-1/2 top-1/2 z-30 flex w-[min(520px,calc(100%-32px))] -translate-x-1/2 -translate-y-1/2 flex-col items-center gap-3 rounded-[28px] border border-white/20 bg-[rgba(17,10,17,0.68)] px-6 py-6 text-center backdrop-blur-[12px]">
      <span className="text-[0.84rem] uppercase tracking-[0.22em] text-rose-200">
        Session Complete
      </span>
      <strong className="text-[clamp(1.5rem,2vw,2.4rem)] font-semibold text-rose-50">
        Best Realm: [{result.realm}]
      </strong>
      <p className="m-0 text-sm text-rose-50/78 sm:text-base">
        The ranking uses your best score within the one-minute session.
      </p>
      <dl className="grid w-full grid-cols-1 gap-3 sm:grid-cols-3">
        <div className="rounded-[18px] bg-white/6 px-3 py-3.5">
          <dt className="text-[0.8rem] text-rose-50/72">Best Score</dt>
          <dd className="mt-1.5 text-xl font-bold text-rose-50">{result.score}</dd>
        </div>
        <div className="rounded-[18px] bg-white/6 px-3 py-3.5">
          <dt className="text-[0.8rem] text-rose-50/72">Best Floor</dt>
          <dd className="mt-1.5 text-xl font-bold text-rose-50">{result.floor}F</dd>
        </div>
        <div className="rounded-[18px] bg-white/6 px-3 py-3.5">
          <dt className="text-[0.8rem] text-rose-50/72">Realm</dt>
          <dd className="mt-1.5 text-xl font-bold text-rose-50">{result.realm}</dd>
        </div>
      </dl>
      <button
        className="rounded-full bg-[linear-gradient(180deg,#ffd0e3,#f291bd)] px-6 py-3.5 font-extrabold text-[#341320] shadow-[0_12px_24px_rgba(242,145,189,0.24)] transition-transform duration-150 hover:-translate-y-0.5"
        type="button"
        onClick={onRestart}
      >
        Restart Session
      </button>
    </div>
  );
}
