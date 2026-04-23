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

function StatCard({ label, value }: { label: string; value: string | number }) {
  return (
    <div className="flex flex-col gap-1 rounded-[10px] border border-[rgba(217,182,122,0.18)] bg-[rgba(38,24,18,0.55)] px-4 py-3.5">
      <span className="text-[0.82rem] text-[#cbb88e]">{label}</span>
      <strong className="text-[1.42rem] font-semibold text-[#f5e8d0]">
        {value}
      </strong>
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
      <aside className="absolute right-4 top-[clamp(5.75rem,9vw,8.25rem)] z-20 grid min-w-[248px] grid-cols-2 gap-3 rounded-[14px] border border-[rgba(217,182,122,0.4)] bg-[linear-gradient(180deg,rgba(46,30,24,0.88),rgba(24,16,14,0.94))] p-4 shadow-[0_8px_28px_rgba(8,4,2,0.55),inset_0_0_0_1px_rgba(217,182,122,0.1)] backdrop-blur-[8px]">
        <StatCard
          label="남은 시간"
          value={formatTimeLeft(snapshot.timeLeftMs)}
        />
        <StatCard label="현재 점수" value={snapshot.score} />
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
        "grid grid-cols-[28px_1fr_auto] items-center gap-2.5 rounded-[8px] px-3 py-2.5",
        participant.isCurrentPlayer
          ? "bg-[linear-gradient(90deg,rgba(217,182,122,0.22),rgba(160,24,40,0.12))] shadow-[inset_0_0_0_1px_rgba(217,182,122,0.5)]"
          : "border border-[rgba(217,182,122,0.1)] bg-[rgba(38,24,18,0.5)]",
      ].join(" ")}
    >
      <span className="font-bold text-[#d9b67a]">{participant.rank}</span>
      <span className="text-[#f5e8d0]">{participant.nickname}</span>
      <span className="font-bold text-[#f5e8d0]">{participant.score}</span>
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
      <aside className="absolute left-4 top-1/2 z-20 flex w-[262px] -translate-y-1/2 flex-col gap-3 rounded-[14px] border border-[rgba(217,182,122,0.4)] bg-[linear-gradient(180deg,rgba(46,30,24,0.88),rgba(24,16,14,0.94))] p-4 shadow-[0_8px_28px_rgba(8,4,2,0.55),inset_0_0_0_1px_rgba(217,182,122,0.1)] backdrop-blur-[8px]">
        <div className="inline-flex items-center justify-center gap-3 text-base font-semibold tracking-[0.2em] text-[#d9b67a] before:h-px before:flex-1 before:bg-current before:opacity-50 before:content-[''] after:h-px after:flex-1 after:bg-current after:opacity-50 after:content-['']">
          매화록
        </div>
        <p className="text-sm text-[#cbb88e]">현재 {snapshot.rank}위</p>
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
          className="h-14 w-14 rounded-full bg-[linear-gradient(180deg,rgba(217,182,122,0.32),rgba(217,182,122,0.1))] text-2xl font-bold text-[#f5e8d0] shadow-[inset_0_0_0_1px_rgba(217,182,122,0.5)] transition-transform duration-150 hover:-translate-y-0.5"
          type="button"
          aria-label="Game info"
        >
          i
        </button>
        <div
          className={[
            "absolute right-0 top-[calc(100%+12px)] z-30 grid w-[min(520px,90vw)] gap-4 rounded-[14px] border border-[rgba(217,182,122,0.45)] bg-[linear-gradient(180deg,rgba(46,30,24,0.94),rgba(24,16,14,0.96))] p-5 shadow-[0_24px_50px_rgba(8,4,2,0.55),inset_0_0_0_1px_rgba(217,182,122,0.12)] transition-all duration-150",
            isOpen
              ? "pointer-events-auto translate-y-0 opacity-100"
              : "pointer-events-none -translate-y-1.5 opacity-0",
            "max-[720px]:left-0 max-[720px]:right-auto",
          ].join(" ")}
        >
          <div className="inline-flex items-center gap-2 text-base font-semibold tracking-[0.2em] text-[#d9b67a] before:h-px before:w-8 before:bg-current before:opacity-50 before:content-['']">
            점수 산정 방식
          </div>
          <p className="text-base leading-7 text-[#cbb88e]">
            {TOOLTIP_COPY.intro}
          </p>
          <div className="grid grid-cols-[52px_1fr] items-center gap-4">
            <div className="relative h-[52px] w-[52px] rounded-[10px] border border-[rgba(217,182,122,0.2)] bg-[rgba(38,24,18,0.65)]">
              <div className="absolute inset-y-2 left-[19px] w-3.5 rounded-full bg-[linear-gradient(180deg,#d9f09b,#6e9238)]" />
              <div className="absolute inset-y-[16px] left-[26px] w-px bg-[rgba(36,83,24,0.6)]" />
            </div>
            <div>
              <strong className="block text-lg text-[#f5e8d0]">적층 성공</strong>
              <span className="block text-base text-[#cbb88e]">
                +{SCORE_RULES.baseScore}
              </span>
            </div>
          </div>
          <div className="grid grid-cols-[52px_1fr] items-center gap-4">
            <div className="relative h-[52px] w-[52px] rounded-[10px] border border-[rgba(217,182,122,0.2)] bg-[rgba(38,24,18,0.65)]">
              <div className="absolute left-[24px] top-[9px] h-9 w-1 rounded-full bg-[linear-gradient(180deg,rgba(255,255,255,0.5),white,rgba(255,166,208,0.4))]" />
              <div className="absolute bottom-[11px] left-[15px] h-[6px] w-[22px] rounded-full bg-[rgba(255,196,221,0.82)]" />
            </div>
            <div>
              <strong className="block text-lg text-[#f5e8d0]">
                정확도 보너스
              </strong>
              <span className="block text-base text-[#cbb88e]">
                매화만리향 +8 / 매화점점 +5 / 매화락락 +2
              </span>
            </div>
          </div>

          <p className="border-t border-[rgba(217,182,122,0.2)] pt-4 text-base leading-7 text-[#cbb88e]">
            {TOOLTIP_COPY.detail}
          </p>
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
  }: {
    snapshot: PlumBlossomSlashSnapshot;
  }) {
    return (
      <>
        {snapshot.status === "ready" ? (
          <div className="pointer-events-none absolute left-1/2 top-1/2 z-20 flex -translate-x-1/2 -translate-y-1/2 flex-col items-center gap-2 rounded-[14px] border border-[rgba(217,182,122,0.45)] bg-[linear-gradient(180deg,rgba(46,30,24,0.88),rgba(24,16,14,0.94))] px-6 py-5 text-center shadow-[0_8px_28px_rgba(8,4,2,0.55),inset_0_0_0_1px_rgba(217,182,122,0.12)] backdrop-blur-[8px]">
            <strong className="text-[clamp(2.2rem,5vw,4.6rem)] font-semibold text-[#d9b67a]">
              {snapshot.readyDisplay.countdownText}
            </strong>
            <p className="m-0 text-sm text-[#cbb88e] sm:text-base">
              {snapshot.readyDisplay.subtitle}
            </p>
          </div>
        ) : null}

        {snapshot.status === "gameOver" ? (
          <div className="pointer-events-none absolute left-1/2 top-1/2 z-20 flex -translate-x-1/2 -translate-y-1/2 flex-col items-center gap-1 rounded-[14px] border border-[rgba(160,24,40,0.55)] bg-[linear-gradient(180deg,rgba(46,30,24,0.88),rgba(28,16,14,0.94))] px-5 py-4 text-center shadow-[0_8px_28px_rgba(8,4,2,0.55),inset_0_0_0_1px_rgba(160,24,40,0.3)] backdrop-blur-[8px]">
            <strong className="text-lg font-semibold text-[#a01828]">실패</strong>
            <span className="text-sm text-[#cbb88e]">다시 시작합니다...</span>
          </div>
        ) : null}

        {snapshot.centerBanner ? (
          <div className="pointer-events-none absolute left-1/2 top-[12%] z-20 flex -translate-x-1/2 flex-col gap-1 rounded-full border border-[rgba(217,182,122,0.5)] bg-[linear-gradient(180deg,rgba(46,30,24,0.88),rgba(28,18,16,0.94))] px-5 py-3 text-center shadow-[0_12px_22px_rgba(8,4,2,0.5),inset_0_0_0_1px_rgba(217,182,122,0.15)] backdrop-blur-sm">
            <strong className="text-[1.08rem] font-semibold text-[#d9b67a]">
              {snapshot.centerBanner.title}
            </strong>
            {snapshot.centerBanner.subtitle ? (
              <span className="text-[0.88rem] text-[#cbb88e]">
                {snapshot.centerBanner.subtitle}
              </span>
            ) : null}
          </div>
        ) : null}

        {snapshot.status === "result" && snapshot.result ? (
          <PlumBlossomSlashResultCard result={snapshot.result} />
        ) : null}
      </>
    );
  },
  (prev, next) => {
    return (
      prev.snapshot.status === next.snapshot.status &&
      prev.snapshot.centerBanner === next.snapshot.centerBanner &&
      prev.snapshot.result === next.snapshot.result &&
      prev.snapshot.readyDisplay.countdownText ===
        next.snapshot.readyDisplay.countdownText &&
      prev.snapshot.readyDisplay.subtitle ===
        next.snapshot.readyDisplay.subtitle
    );
  },
);

function PlumBlossomSlashResultCard({
  result,
}: {
  result: PlumBlossomSlashResult;
}) {
  return (
    <div className="absolute left-1/2 top-1/2 z-30 flex w-[min(520px,calc(100%-32px))] -translate-x-1/2 -translate-y-1/2 flex-col items-center gap-3 rounded-[14px] border border-[rgba(217,182,122,0.45)] bg-[linear-gradient(180deg,rgba(46,30,24,0.94),rgba(24,16,14,0.96))] px-6 py-6 text-center shadow-[0_24px_50px_rgba(8,4,2,0.55),inset_0_0_0_1px_rgba(217,182,122,0.12)] backdrop-blur-[8px]">
      <span className="text-[1.84rem] tracking-[0.18em] text-[#d9b67a]">
        게임 종료
      </span>
      <strong className="text-[clamp(1.5rem,2vw,2.4rem)] font-semibold text-[#f5e8d0]">
        당신의 경지는... <span className="text-[#a01828]">[{result.realm}]</span>
      </strong>
    </div>
  );
}
