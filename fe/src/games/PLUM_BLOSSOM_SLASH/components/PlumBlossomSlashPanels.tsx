import { memo, useEffect, useState } from "react";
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
          "text-[0.9rem] font-semibold tracking-[0.32em]",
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
              ? "bg-[linear-gradient(180deg,#fbe3a4,#d9b67a_45%,#a8854e)] bg-clip-text text-transparent [filter:drop-shadow(0_0_3px_rgba(0,0,0,0.8))_drop-shadow(0_2px_6px_rgba(0,0,0,0.65))]"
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
      <aside className="absolute right-4 top-[clamp(5.75rem,9cqw,8.25rem)] z-20 flex items-end gap-4">
        <HudStat
          label="남은 시간"
          value={formatTimeLeft(snapshot.timeLeftMs)}
          danger={timeIsDanger}
        />
        <div className="h-10 w-px bg-[linear-gradient(180deg,transparent,rgba(217,182,122,0.4),transparent)]" />
        <HudStat label="현재 점수" value={snapshot.score} accent />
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
    const rankingBoard = snapshot.rankingBoard;

    return (
      <aside className="absolute left-5 top-[54%] z-20 flex w-[210px] -translate-y-1/2 flex-col gap-2.5 rounded-[14px] border border-[rgba(217,182,122,0.4)] bg-[linear-gradient(180deg,rgba(46,30,24,0.88),rgba(24,16,14,0.94))] px-3 py-5 shadow-[0_8px_28px_rgba(8,4,2,0.55),inset_0_0_0_1px_rgba(217,182,122,0.1)] backdrop-blur-[8px] sm:left-6 lg:left-8">
        <div className="inline-flex items-center justify-center gap-3 text-lg font-semibold tracking-[0.2em] text-[#d9b67a] before:h-px before:flex-1 before:bg-current before:opacity-50 before:content-[''] after:h-px after:flex-1 after:bg-current after:opacity-50 after:content-['']">
          실시간 랭킹
        </div>
        <p className="-mt-1 text-center text-[0.72rem] tracking-wider text-[#cbb88e]/75">
          ※ 최고 점수 기준
        </p>
        <div className="mt-1 flex items-baseline justify-center gap-1.5 rounded-[10px] border border-[rgba(217,182,122,0.3)] bg-[rgba(38,24,18,0.55)] py-1.5">
          <span className="text-sm font-medium text-[#cbb88e]">현재</span>
          <strong className="bg-[linear-gradient(180deg,#fbe3a4,#d9b67a_50%,#a8854e)] bg-clip-text font-joseon-nums text-[1.65rem] font-bold leading-none text-transparent [filter:drop-shadow(0_0_2px_rgba(0,0,0,0.6))]">
            {snapshot.rank}
          </strong>
          <span className="text-sm font-medium text-[#cbb88e]">위</span>
        </div>
        <ol className="flex list-none flex-col gap-1.5 p-0">
          {(() => {
            // top5 + 본인 row (6위 이하일 때만 본인 추가) — FROG_HOP 패턴과 동일.
            // BE는 전체 player 보내지만 좌측 보드는 5+1행으로 제한해 시각 정리.
            const me = rankingBoard.find((p) => p.isCurrentPlayer);
            const myRank = me?.rank ?? 0;
            const meInTop5 = myRank > 0 && myRank <= 5;
            const top5 = rankingBoard.slice(0, 5);
            const showSelfRow = !meInTop5 && me !== undefined;
            return (
              <>
                {top5.map((participant) => (
                  <RankingRow
                    key={`top-${participant.nickname}-${participant.rank}`}
                    participant={participant}
                  />
                ))}
                {showSelfRow && me && (
                  <>
                    <li className="flex items-center gap-1.5 px-1 text-[0.6rem] tracking-[0.3em] text-[#cbb88e]/40">
                      <span className="h-px flex-1 bg-[rgba(217,182,122,0.18)]" />
                      <span>···</span>
                      <span className="h-px flex-1 bg-[rgba(217,182,122,0.18)]" />
                    </li>
                    <RankingRow
                      key={`self-${me.nickname}-${me.rank}`}
                      participant={me}
                    />
                  </>
                )}
              </>
            );
          })()}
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
    const isBlinking = snapshot.tooltipForcedOpen && !hovered;

    return (
      <div
        className="relative flex items-center gap-3"
        onPointerEnter={() => setHovered(true)}
        onPointerLeave={() => setHovered(false)}
      >
        {!hovered ? (
          <div
            className={[
              "flex items-center gap-2 rounded-full border border-[rgba(217,182,122,0.55)] bg-[rgba(20,10,8,0.72)] px-3 py-1 text-[0.82rem] font-semibold tracking-[0.18em] text-[#fbe3a4] shadow-[0_2px_10px_rgba(0,0,0,0.55),inset_0_0_0_1px_rgba(255,236,190,0.2),0_0_14px_rgba(217,182,122,0.25)] backdrop-blur-sm [text-shadow:0_0_3px_rgba(0,0,0,1),0_2px_4px_rgba(0,0,0,0.8)]",
              isBlinking ? "animate-pulse" : "",
            ].join(" ")}
          >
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
            "absolute right-0 top-[calc(100%+12px)] z-30 grid w-fit min-w-[340px] max-w-[90cqw] gap-3 px-16 py-14 transition-all duration-150",
            isOpen
              ? "pointer-events-auto translate-y-0 opacity-100"
              : "pointer-events-none -translate-y-1.5 opacity-0",
            "max-[720px]:left-0 max-[720px]:right-auto",
          ].join(" ")}
          style={{
            backgroundImage: `url(${PLUM_BLOSSOM_ASSETS.frameSquare})`,
            backgroundSize: "100% 100%",
            backgroundRepeat: "no-repeat",
          }}
        >
          <div className="text-center text-base font-semibold tracking-[0.2em] text-[#d9b67a]">
            점수 산정 방식
          </div>
          <div>
            <strong className="block text-base text-[#f5e8d0]">
              적층 성공
            </strong>
            <span className="block text-sm text-[#cbb88e]">
              +{SCORE_RULES.baseScore}
            </span>
          </div>
          <div>
            <strong className="block text-base text-[#f5e8d0]">
              정확도 보너스
            </strong>
            <div className="mt-1 grid grid-cols-[max-content_auto] items-baseline gap-x-3 gap-y-0.5 text-sm">
              <span className="font-semibold text-[#d4537a]">매화만리향</span>
              <span className="font-bold text-[#f5e8d0]">+10</span>
              <span className="font-semibold text-[#e88aac]">매화분분</span>
              <span className="font-bold text-[#f5e8d0]">+8</span>
              <span className="font-semibold text-[#f0a8c2]">매화점점</span>
              <span className="font-bold text-[#f5e8d0]">+6</span>
              <span className="font-semibold text-[#f6c4d6]">매화만개</span>
              <span className="font-bold text-[#f5e8d0]">+4</span>
              <span className="font-semibold text-[#fbdfeb]">매화락락</span>
              <span className="font-bold text-[#f5e8d0]">+2</span>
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
          <div
            className="pointer-events-none absolute left-1/2 top-1/2 z-20 flex -translate-x-1/2 -translate-y-1/2 flex-col items-center gap-3 px-20 py-14 text-center"
            style={{
              backgroundImage: `url(${PLUM_BLOSSOM_ASSETS.frameSquare})`,
              backgroundSize: "100% 100%",
              backgroundRepeat: "no-repeat",
            }}
          >
            <strong
              className={[
                "text-[clamp(1.7rem,3.8cqw,3.4rem)] font-bold leading-none text-[#d9b67a] [text-shadow:0_0_12px_rgba(217,182,122,0.4),0_4px_10px_rgba(0,0,0,0.6)]",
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
              <div className="relative h-[150px] w-[210px] overflow-hidden rounded-[10px] border border-[rgba(217,182,122,0.25)] bg-[rgba(20,12,10,0.7)]">
                <div
                  className="absolute inset-x-0 mx-auto h-3 w-[120px]"
                  style={{
                    bottom: "8px",
                    backgroundImage: `url(${PLUM_BLOSSOM_ASSETS.platform})`,
                    backgroundSize: "100% 100%",
                    backgroundRepeat: "no-repeat",
                  }}
                />
                <div
                  className="absolute inset-x-0 mx-auto h-3 w-[106px]"
                  style={{
                    bottom: "20px",
                    backgroundImage: `url(${PLUM_BLOSSOM_ASSETS.platform})`,
                    backgroundSize: "100% 100%",
                    backgroundRepeat: "no-repeat",
                    animation: "demoPiece1 3.3s ease-out infinite",
                  }}
                />
                <div
                  className="absolute inset-x-0 mx-auto h-3 w-[94px]"
                  style={{
                    bottom: "32px",
                    backgroundImage: `url(${PLUM_BLOSSOM_ASSETS.platform})`,
                    backgroundSize: "100% 100%",
                    backgroundRepeat: "no-repeat",
                    animation: "demoPiece2 3.3s ease-out infinite",
                  }}
                />
                <div
                  className="absolute inset-x-0 mx-auto h-3 w-[84px]"
                  style={{
                    bottom: "44px",
                    backgroundImage: `url(${PLUM_BLOSSOM_ASSETS.platform})`,
                    backgroundSize: "100% 100%",
                    backgroundRepeat: "no-repeat",
                    animation: "demoPiece3 3.3s ease-out infinite",
                  }}
                />
                <div
                  className="absolute inset-x-0 mx-auto h-3 w-[84px]"
                  style={{
                    top: "20px",
                    backgroundImage: `url(${PLUM_BLOSSOM_ASSETS.platform})`,
                    backgroundSize: "100% 100%",
                    backgroundRepeat: "no-repeat",
                    animation:
                      "demoActiveSwing 1.6s ease-in-out infinite alternate",
                  }}
                />
                <div
                  className="absolute flex flex-col items-center gap-0.5"
                  style={{
                    top: "44px",
                    right: "20px",
                    animation: "demoCursorPulse 3.3s ease-in-out infinite",
                  }}
                >
                  <img
                    src="https://img.icons8.com/windows/32/fbe3a4/hand-cursor.png"
                    alt=""
                    aria-hidden="true"
                    draggable={false}
                    width={28}
                    height={28}
                    className="select-none [filter:drop-shadow(0_0_2px_rgba(0,0,0,0.8))]"
                  />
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
          <div
            className="pointer-events-none absolute left-1/2 top-1/2 z-20 flex min-w-[380px] -translate-x-1/2 -translate-y-1/2 flex-col items-center gap-3 px-20 py-16 text-center"
            style={{
              backgroundImage: `url(${PLUM_BLOSSOM_ASSETS.frameHorizontal})`,
              backgroundSize: "100% 100%",
              backgroundRepeat: "no-repeat",
            }}
          >
            <span className="text-lg font-semibold tracking-[0.4em] text-[#ff9f9f] [text-shadow:0_0_3px_rgba(0,0,0,1),0_2px_5px_rgba(0,0,0,0.85)]">
              수련 실패
            </span>
            <strong className="text-[clamp(2rem,4.5cqw,3.2rem)] font-bold text-[#ff5252] [text-shadow:0_0_16px_rgba(255,82,82,0.5),0_0_5px_rgba(0,0,0,0.7),0_4px_10px_rgba(0,0,0,0.7)]">
              실패
            </strong>
            <span className="text-lg text-[#e8ceaa] tracking-wider [text-shadow:0_0_3px_rgba(0,0,0,1),0_2px_5px_rgba(0,0,0,0.85)]">
              다시 시작합니다...
            </span>
          </div>
        ) : null}

        {snapshot.centerBanner ? (
          <div className="pointer-events-none absolute left-1/2 top-[10%] z-20 flex -translate-x-1/2 flex-col items-center gap-1 text-center">
            <strong className="bg-[linear-gradient(180deg,#e0eeff,#9ec6e8_50%,#4a7da5)] bg-clip-text text-[clamp(1.8rem,3.5cqw,2.8rem)] font-bold leading-tight text-transparent [filter:drop-shadow(0_0_3px_rgba(0,0,0,1))_drop-shadow(0_0_8px_rgba(0,0,0,0.95))_drop-shadow(0_0_14px_rgba(150,200,240,0.55))]">
              {snapshot.centerBanner.title}
            </strong>
          </div>
        ) : null}

        {snapshot.status === "result" && snapshot.result ? (
          <>
            {/* 결과 보드 표시 시 뒷배경 블러 처리 (카드 외 영역). */}
            <div className="pointer-events-none absolute inset-0 z-25 bg-black/45 backdrop-blur-md" />
            <PlumBlossomSlashResultCard
              result={snapshot.result}
              snapshot={snapshot}
            />
          </>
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
  snapshot,
}: {
  result: PlumBlossomSlashResult;
  snapshot: PlumBlossomSlashSnapshot;
}) {
  const rankingBoard = snapshot.rankingBoard ?? [];
  return (
    <div className="absolute left-1/2 top-1/2 z-30 flex w-[min(380px,calc(100%-32px))] -translate-x-1/2 -translate-y-1/2 flex-col items-center gap-3 rounded-[14px] border border-[rgba(217,182,122,0.4)] bg-[linear-gradient(180deg,rgba(46,30,24,0.88),rgba(24,16,14,0.94))] px-5 py-5 text-center shadow-[0_8px_28px_rgba(8,4,2,0.55),inset_0_0_0_1px_rgba(217,182,122,0.1)] backdrop-blur-sm">
      <div className="absolute top-3 left-3">
        <CountdownRing durationSec={7} />
      </div>
      <span className="inline-flex items-center justify-center gap-2 text-[1.1rem] font-semibold tracking-[0.2em] text-[#d9b67a] before:h-px before:w-8 before:bg-current before:opacity-50 before:content-[''] after:h-px after:w-8 after:bg-current after:opacity-50 after:content-['']">
        게임 종료
      </span>
      <strong className="whitespace-nowrap text-[1rem] font-semibold text-[#f5e8d0]">
        당신의 경지는...{" "}
        <span className="text-[#d9b67a] [text-shadow:0_0_18px_rgba(217,182,122,0.55),0_2px_6px_rgba(0,0,0,0.5)]">
          「{result.realm}」
        </span>
      </strong>

      {rankingBoard.length > 0 ? (
        <div className="mt-1 w-full">
          <ol className="flex list-none flex-col gap-1 p-0">
            {(() => {
              // top5 + 본인 row (6위 이하일 때만 본인 추가) — 다른 게임 패턴과 통일.
              const me = rankingBoard.find((p) => p.isCurrentPlayer);
              const myRank = me?.rank ?? 0;
              const meInTop5 = myRank > 0 && myRank <= 5;
              const top5 = rankingBoard.slice(0, 5);
              const showSelfRow = !meInTop5 && me !== undefined;
              const renderRow = (
                participant: typeof rankingBoard[number],
                key: string,
              ) => (
                <li
                  key={key}
                  className={[
                    "grid grid-cols-[28px_minmax(0,1fr)_auto] items-center gap-3 rounded-md border px-3 py-1.5 text-[0.85rem]",
                    participant.isCurrentPlayer
                      ? "border-[rgba(217,182,122,0.6)] bg-[rgba(217,182,122,0.18)] text-[#fbe3a4]"
                      : "border-[rgba(217,182,122,0.18)] bg-[rgba(38,24,18,0.55)] text-[#cbb88e]",
                  ].join(" ")}
                >
                  <span className="font-joseon-nums font-bold">
                    {participant.rank}
                  </span>
                  <span className="min-w-0 truncate text-left">
                    {participant.nickname}
                  </span>
                  <strong className="font-joseon-nums">
                    {participant.score}
                  </strong>
                </li>
              );
              return (
                <>
                  {top5.map((p) =>
                    renderRow(p, `top-${p.nickname}-${p.rank}`),
                  )}
                  {showSelfRow && me && (
                    <>
                      <li className="flex items-center gap-1.5 px-1 text-[0.6rem] tracking-[0.3em] text-[#cbb88e]/40">
                        <span className="h-px flex-1 bg-[rgba(217,182,122,0.18)]" />
                        <span>···</span>
                        <span className="h-px flex-1 bg-[rgba(217,182,122,0.18)]" />
                      </li>
                      {renderRow(me, `self-${me.nickname}-${me.rank}`)}
                    </>
                  )}
                </>
              );
            })()}
          </ol>
        </div>
      ) : null}
    </div>
  );
}

function CountdownRing({ durationSec }: { durationSec: number }) {
  const size = 44;
  const center = size / 2;
  const radius = 18;
  const circumference = 2 * Math.PI * radius;
  const [offset, setOffset] = useState(0);

  useEffect(() => {
    const id = window.requestAnimationFrame(() => setOffset(circumference));
    return () => window.cancelAnimationFrame(id);
  }, [circumference]);

  return (
    <div className="relative flex items-center justify-center">
      <svg
        width={size}
        height={size}
        viewBox={`0 0 ${size} ${size}`}
        className="-rotate-90"
      >
        <circle
          cx={center}
          cy={center}
          r={radius}
          fill="transparent"
          stroke="rgba(217,182,122,0.18)"
          strokeWidth={4}
        />
        <circle
          cx={center}
          cy={center}
          r={radius}
          fill="transparent"
          stroke="#d9b67a"
          strokeWidth={4}
          strokeLinecap="round"
          strokeDasharray={circumference}
          strokeDashoffset={offset}
          style={{
            transition: `stroke-dashoffset ${durationSec}s linear`,
          }}
        />
      </svg>
      <span className="absolute text-[0.55rem] tracking-[0.08em] text-[#d9b67a]">
        대기
      </span>
    </div>
  );
}
