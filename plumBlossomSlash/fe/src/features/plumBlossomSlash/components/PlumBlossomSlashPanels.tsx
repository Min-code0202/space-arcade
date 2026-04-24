import { memo, useDeferredValue, useState } from "react";
import { PLUM_BLOSSOM_ASSETS } from "../assets";
import { SCORE_RULES } from "../config";
import type {
  PlumBlossomSlashResult,
  PlumBlossomSlashSnapshot,
  RankingParticipant,
} from "../types";

function formatTimeLeft(timeLeftMs: number) {
  const totalSeconds = Math.max(0, Math.ceil(timeLeftMs / 1000));
  return String(totalSeconds);
}

function HudStat({
  label,
  value,
  accent = false,
  danger = false,
}: {
  label: string;
  value: string | number;
  accent?: boolean;
  danger?: boolean;
}) {
  return (
    <div className="flex min-w-[68px] flex-col items-center gap-1">
      <span
        className={[
          "text-[0.78rem] font-semibold tracking-[0.32em]",
          "[text-shadow:0_0_3px_rgba(0,0,0,1),0_0_6px_rgba(0,0,0,0.9),0_2px_4px_rgba(0,0,0,0.85)]",
          danger ? "text-[#ff9b9b] animate-pulse" : "text-[#e8ceaa]",
        ].join(" ")}
      >
        {label}
      </span>
      <strong
        className={[
          "font-joseon-nums text-[1.95rem] font-bold leading-none tabular-nums tracking-[0.04em]",
          danger
            ? "text-[#ff5252] animate-pulse [text-shadow:0_0_4px_rgba(0,0,0,1),0_0_10px_rgba(0,0,0,0.95),0_0_18px_rgba(255,82,82,0.7),0_3px_7px_rgba(0,0,0,0.9)]"
            : accent
              ? "bg-[linear-gradient(180deg,#fbe3a4,#d9b67a_45%,#a8854e)] bg-clip-text text-transparent [filter:drop-shadow(0_0_3px_rgba(0,0,0,1))_drop-shadow(0_0_6px_rgba(0,0,0,0.9))_drop-shadow(0_3px_8px_rgba(0,0,0,0.85))]"
              : "text-[#f5e8d0] [text-shadow:0_0_3px_rgba(0,0,0,1),0_0_8px_rgba(0,0,0,0.95),0_0_16px_rgba(0,0,0,0.8),0_3px_7px_rgba(0,0,0,0.9)]",
        ].join(" ")}
      >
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
    const timeIsDanger = snapshot.timeLeftMs <= 5000 && snapshot.timeLeftMs > 0;
    return (
      <aside className="absolute right-4 top-[clamp(5.75rem,9vw,8.25rem)] z-20 flex items-end gap-4">
        <HudStat
          label="시간"
          value={formatTimeLeft(snapshot.timeLeftMs)}
          danger={timeIsDanger}
        />
        <div className="h-10 w-px bg-[linear-gradient(180deg,transparent,rgba(217,182,122,0.4),transparent)]" />
        <HudStat label="점수" value={snapshot.score} accent />
        <div className="h-10 w-px bg-[linear-gradient(180deg,transparent,rgba(217,182,122,0.4),transparent)]" />
        <HudStat label="최고 층" value={snapshot.bestFloor} />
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
        "grid grid-cols-[24px_1fr_auto] items-center gap-1.5 rounded-[8px] px-3 py-2",
        participant.isCurrentPlayer
          ? "bg-[linear-gradient(90deg,rgba(217,182,122,0.22),rgba(160,24,40,0.12))] shadow-[inset_0_0_0_1px_rgba(217,182,122,0.5)]"
          : "border border-[rgba(217,182,122,0.1)] bg-[rgba(38,24,18,0.5)]",
      ].join(" ")}
    >
      <span className="font-joseon-nums text-base font-bold text-[#d9b67a]">
        {participant.rank}
      </span>
      <span className="text-base text-[#f5e8d0]">{participant.nickname}</span>
      <span className="font-joseon-nums text-base font-bold text-[#f5e8d0]">
        {participant.score}
      </span>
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
      <aside className="absolute left-5 top-[54%] z-20 flex w-[210px] -translate-y-1/2 flex-col gap-2.5 rounded-[14px] border border-[rgba(217,182,122,0.4)] bg-[linear-gradient(180deg,rgba(46,30,24,0.88),rgba(24,16,14,0.94))] px-3 py-5 shadow-[0_8px_28px_rgba(8,4,2,0.55),inset_0_0_0_1px_rgba(217,182,122,0.1)] backdrop-blur-[8px] sm:left-6 lg:left-8">
        <div className="inline-flex items-center justify-center gap-3 text-lg font-semibold tracking-[0.2em] text-[#d9b67a] before:h-px before:flex-1 before:bg-current before:opacity-50 before:content-[''] after:h-px after:flex-1 after:bg-current after:opacity-50 after:content-['']">
          실시간 랭킹
        </div>
        <div className="mt-1 flex items-baseline justify-center gap-1.5 rounded-[10px] border border-[rgba(217,182,122,0.3)] bg-[rgba(38,24,18,0.55)] py-1.5">
          <span className="text-sm font-medium text-[#cbb88e]">현재</span>
          <strong className="bg-[linear-gradient(180deg,#fbe3a4,#d9b67a_50%,#a8854e)] bg-clip-text font-joseon-nums text-[1.65rem] font-bold leading-none text-transparent [filter:drop-shadow(0_0_2px_rgba(0,0,0,0.6))]">
            {snapshot.rank}
          </strong>
          <span className="text-sm font-medium text-[#cbb88e]">위</span>
        </div>
        <ol className="flex list-none flex-col gap-1.5 p-0">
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
    const isOpen = hovered;
    const showHint = snapshot.tooltipForcedOpen && !hovered;

    return (
      <div
        className="relative flex items-center gap-3"
        onPointerEnter={() => setHovered(true)}
        onPointerLeave={() => setHovered(false)}
      >
        {showHint ? (
          <div className="flex items-center gap-2 text-base font-semibold tracking-[0.15em] text-[#d9b67a] [text-shadow:0_0_3px_rgba(0,0,0,1),0_0_6px_rgba(0,0,0,0.9),0_2px_4px_rgba(0,0,0,0.85)] animate-pulse">
            <span>점수 산정 방식</span>
          </div>
        ) : null}
        <button
          className="flex h-12 w-12 items-center justify-center rounded-full border-2 border-[rgba(217,182,122,0.7)] bg-[rgba(46,30,24,0.5)] font-serif text-2xl font-semibold italic leading-none text-[#f5e8d0] shadow-[0_2px_10px_rgba(0,0,0,0.4),0_0_14px_rgba(217,182,122,0.25)] backdrop-blur-sm transition-all duration-150 hover:-translate-y-0.5 hover:border-[#f5e8d0] hover:text-[#fff7e3] hover:shadow-[0_4px_14px_rgba(0,0,0,0.5),0_0_20px_rgba(217,182,122,0.5)]"
          type="button"
          aria-label="Game info"
        >
          i
        </button>
        <div
          className={[
            "absolute right-0 top-[calc(100%+12px)] z-30 grid w-fit min-w-[280px] max-w-[90vw] gap-4 rounded-[14px] border-2 border-[rgba(217,182,122,0.75)] bg-[linear-gradient(180deg,rgba(20,10,8,0.97),rgba(8,4,4,0.98))] p-6 shadow-[0_28px_60px_rgba(0,0,0,0.85),inset_0_0_0_1px_rgba(255,236,190,0.18),0_0_40px_rgba(217,182,122,0.25)] transition-all duration-150",
            isOpen
              ? "pointer-events-auto translate-y-0 opacity-100"
              : "pointer-events-none -translate-y-1.5 opacity-0",
            "max-[720px]:left-0 max-[720px]:right-auto",
          ].join(" ")}
        >
          <div className="inline-flex items-center gap-2 text-base font-semibold tracking-[0.2em] text-[#d9b67a] before:h-px before:w-8 before:bg-current before:opacity-50 before:content-[''] after:h-px after:w-8 after:bg-current after:opacity-50 after:content-['']">
            점수 산정 방식
          </div>
          <div>
            <strong className="block text-lg text-[#f5e8d0]">적층 성공</strong>
            <span className="block text-base text-[#cbb88e]">
              +{SCORE_RULES.baseScore}
            </span>
          </div>
          <div>
            <strong className="block text-lg text-[#f5e8d0]">
              정확도 보너스
            </strong>
            <div className="mt-1 grid grid-cols-[max-content_auto] items-baseline gap-x-4 gap-y-1 text-base">
              <span className="font-semibold text-[#d4537a]">매화만리향</span>
              <span className="font-joseon-nums font-bold text-[#f5e8d0]">
                +10
              </span>
              <span className="font-semibold text-[#e88aac]">매화분분</span>
              <span className="font-joseon-nums font-bold text-[#f5e8d0]">
                +8
              </span>
              <span className="font-semibold text-[#f0a8c2]">매화점점</span>
              <span className="font-joseon-nums font-bold text-[#f5e8d0]">
                +6
              </span>
              <span className="font-semibold text-[#f6c4d6]">매화만개</span>
              <span className="font-joseon-nums font-bold text-[#f5e8d0]">
                +4
              </span>
              <span className="font-semibold text-[#fbdfeb]">매화락락</span>
              <span className="font-joseon-nums font-bold text-[#f5e8d0]">
                +2
              </span>
            </div>
          </div>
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
          <div className="pointer-events-none absolute left-1/2 top-1/2 z-20 flex -translate-x-1/2 -translate-y-1/2 flex-col items-center gap-3 rounded-[16px] border border-[rgba(217,182,122,0.45)] bg-[linear-gradient(180deg,rgba(46,30,24,0.9),rgba(24,16,14,0.95))] px-8 py-6 text-center shadow-[0_8px_28px_rgba(8,4,2,0.6),inset_0_0_0_1px_rgba(217,182,122,0.12)] backdrop-blur-[8px]">
            <strong
              className={[
                "text-[clamp(2.2rem,5vw,4.6rem)] font-bold leading-none text-[#d9b67a] [text-shadow:0_0_12px_rgba(217,182,122,0.4),0_4px_10px_rgba(0,0,0,0.6)]",
                /^\d/.test(snapshot.readyDisplay.countdownText)
                  ? "font-joseon-nums"
                  : "",
              ].join(" ")}
            >
              {snapshot.readyDisplay.countdownText}
            </strong>
            <p className="m-0 text-base text-[#cbb88e] tracking-wider sm:text-lg">
              {snapshot.readyDisplay.subtitle}
            </p>
            <div className="mt-2 flex flex-col items-center gap-2">
              <div className="relative h-[130px] w-[210px] overflow-hidden rounded-[10px] border border-[rgba(217,182,122,0.25)] bg-[rgba(20,12,10,0.7)]">
                <div
                  className="absolute h-3 w-[120px] -translate-x-1/2"
                  style={{
                    bottom: "8px",
                    left: "50%",
                    backgroundImage: `url(${PLUM_BLOSSOM_ASSETS.platform})`,
                    backgroundSize: "100% 100%",
                    backgroundRepeat: "no-repeat",
                  }}
                />
                <div
                  className="absolute h-3 w-[106px]"
                  style={{
                    bottom: "24px",
                    left: "50%",
                    backgroundImage: `url(${PLUM_BLOSSOM_ASSETS.platform})`,
                    backgroundSize: "100% 100%",
                    backgroundRepeat: "no-repeat",
                    animation: "demoPiece1 3.3s ease-out infinite",
                  }}
                />
                <div
                  className="absolute h-3 w-[94px]"
                  style={{
                    bottom: "40px",
                    left: "50%",
                    backgroundImage: `url(${PLUM_BLOSSOM_ASSETS.platform})`,
                    backgroundSize: "100% 100%",
                    backgroundRepeat: "no-repeat",
                    animation: "demoPiece2 3.3s ease-out infinite",
                  }}
                />
                <div
                  className="absolute h-3 w-[84px]"
                  style={{
                    bottom: "56px",
                    left: "50%",
                    backgroundImage: `url(${PLUM_BLOSSOM_ASSETS.platform})`,
                    backgroundSize: "100% 100%",
                    backgroundRepeat: "no-repeat",
                    animation: "demoPiece3 3.3s ease-out infinite",
                  }}
                />
                <div
                  className="absolute flex items-center gap-2"
                  style={{
                    top: "8px",
                    left: "50%",
                    animation: "demoCursorPulse 3.3s ease-in-out infinite",
                  }}
                >
                  <span className="text-xl">👆</span>
                  <span
                    className="text-[0.78rem] font-semibold tracking-wider text-[#fbe3a4] [text-shadow:0_0_3px_rgba(0,0,0,1),0_0_6px_rgba(0,0,0,0.9)]"
                    style={{
                      animation: "demoClickHint 3.3s ease-in-out infinite",
                    }}
                  >
                    클릭!
                  </span>
                </div>
              </div>
            </div>
          </div>
        ) : null}

        {snapshot.status === "gameOver" ? (
          <div className="pointer-events-none absolute left-1/2 top-1/2 z-20 flex min-w-[320px] -translate-x-1/2 -translate-y-1/2 flex-col items-center gap-3 rounded-[20px] border-2 border-[rgba(160,24,40,0.6)] bg-[linear-gradient(180deg,rgba(46,30,24,0.94),rgba(28,12,12,0.97))] px-12 py-8 text-center shadow-[0_16px_50px_rgba(8,4,2,0.75),inset_0_0_0_1px_rgba(160,24,40,0.35)] backdrop-blur-[10px]">
            <span className="inline-flex items-center justify-center gap-3 self-stretch text-sm font-semibold tracking-[0.4em] text-[#ff8888] before:h-px before:flex-1 before:bg-current before:opacity-50 before:content-[''] after:h-px after:flex-1 after:bg-current after:opacity-50 after:content-['']">
              수련 실패
            </span>
            <strong className="text-[clamp(2.6rem,5.5vw,4.2rem)] font-bold text-[#ff5252] [text-shadow:0_0_18px_rgba(255,82,82,0.55),0_0_6px_rgba(0,0,0,0.6),0_4px_10px_rgba(0,0,0,0.7)]">
              실패
            </strong>
            <span className="text-base text-[#cbb88e] tracking-wider">
              다시 시작합니다...
            </span>
          </div>
        ) : null}

        {snapshot.centerBanner ? (
          <div className="pointer-events-none absolute left-1/2 top-[10%] z-20 flex -translate-x-1/2 flex-col items-center gap-1 text-center">
            <strong className="bg-[linear-gradient(180deg,#e0eeff,#9ec6e8_50%,#4a7da5)] bg-clip-text text-[clamp(1.8rem,3.5vw,2.8rem)] font-bold leading-tight text-transparent [filter:drop-shadow(0_0_3px_rgba(0,0,0,1))_drop-shadow(0_0_8px_rgba(0,0,0,0.95))_drop-shadow(0_0_14px_rgba(150,200,240,0.55))]">
              {snapshot.centerBanner.title}
            </strong>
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
      <span className="inline-flex items-center justify-center gap-3 text-[1.84rem] font-semibold tracking-[0.2em] text-[#d9b67a] before:h-px before:w-16 before:bg-current before:opacity-50 before:content-[''] after:h-px after:w-16 after:bg-current after:opacity-50 after:content-['']">
        게임 종료
      </span>
      <strong className="text-[clamp(1.5rem,2vw,2.4rem)] font-semibold text-[#f5e8d0]">
        당신의 경지는...{" "}
        <span className="text-[#d9b67a] [text-shadow:0_0_18px_rgba(217,182,122,0.55),0_2px_6px_rgba(0,0,0,0.5)]">
          「{result.realm}」
        </span>
      </strong>
    </div>
  );
}
