import { useCallback, useMemo, useRef, useState } from "react";
import { motion, AnimatePresence } from "framer-motion";
import {
  useElementClashGame,
  type Cell,
} from "./hooks/useElementClashGame";
import {
  ELEMENT_COLORS,
  ELEMENT_IMAGES,
  GAME_DURATION,
  GRID_SIZE,
  type Element,
} from "./assets";
import type {
  RankUpdateMinigamePayload,
  RankMinigamePayload,
} from "./socket/types";
import ElementClashResultRanking, {
  type RankingParticipant,
} from "./components/ElementClashResultRanking";

function formatTime(t: number) {
  return String(t);
}

function TimerBar({ timeLeft }: { timeLeft: number }) {
  const pct = (timeLeft / GAME_DURATION) * 100;
  // 비비드 자연 톤: 밝은 풀 녹색(여유) → 황금(주의) → 빨강(위급).
  const color = pct > 50 ? "#4ade80" : pct > 25 ? "#fbbf24" : "#f87171";
  const urgent = timeLeft <= 10;
  return (
    <div className="w-full rounded-full h-4 bg-white/10 overflow-hidden relative">
      <motion.div
        className="h-full rounded-full transition-all"
        style={{ width: `${pct}%`, background: color }}
        animate={urgent ? { opacity: [1, 0.5, 1] } : {}}
        transition={{ duration: 0.5, repeat: Infinity }}
      />
    </div>
  );
}

interface RankSidebarProps {
  liveRanking: RankUpdateMinigamePayload | null;
  myNickname: string;
}

function rankColor(rank: number): string {
  if (rank === 1) return "#fde047"; // gold
  if (rank === 2) return "#e2e8f0"; // silver
  if (rank === 3) return "#fdba74"; // bronze
  return "#fef3c7"; // cream (4위 이하 — 자연 톤)
}

function RankSidebar({
  liveRanking,
  myNickname,
  myScore,
}: RankSidebarProps & { myScore: number }) {
  const entries = (liveRanking?.participants ?? []).map((p) => ({
    nickname: p.nickname,
    rank: Number(p.rank) || 0,
    score: p.score,
  }));
  const meFromBE = entries.find((e) => e.nickname === myNickname);
  const myRank = meFromBE?.rank ?? 0;
  const myDisplayScore = meFromBE?.score ?? myScore;

  return (
    <div className="hidden md:flex flex-col w-64 select-none element-rank-panel overflow-hidden">
      {/* 헤더 — 단순한 라벨만 (폰트만 살짝 ↑) */}
      <div className="px-4 py-2.5 border-b border-white/10">
        <p className="text-base tracking-wider text-amber-100 font-bold">
          실시간 순위
        </p>
      </div>

      {/* 본인 chip — 한 줄, 황금 백라이트 (자연 톤) */}
      <div
        className="px-4 py-2.5 flex items-center justify-between border-b border-white/10"
        style={{ background: "rgba(251,191,36,0.14)" }}
      >
        <div className="flex items-center gap-2">
          <span className="text-xs tracking-wide text-amber-200/85 font-bold">
            내 순위
          </span>
          <span className="text-lg font-black tabular-nums text-white">
            {myRank > 0 ? `${myRank}위` : "—"}
          </span>
        </div>
        <motion.span
          key={myDisplayScore}
          className="text-lg font-black tabular-nums text-yellow-200"
          initial={{ scale: 1.2 }}
          animate={{ scale: 1 }}
          transition={{ duration: 0.2 }}
        >
          {myDisplayScore.toLocaleString()}
        </motion.span>
      </div>

      {/* 일반 순위 리스트 (폰트만 살짝 ↑, padding 그대로) */}
      <div className="flex flex-col gap-1 p-2.5">
        {entries.length === 0 && (
          <p className="text-white/40 text-base text-center py-3">집계 중…</p>
        )}
        {entries.slice(0, 8).map((e) => {
          const isMe = e.nickname === myNickname;
          return (
            <motion.div
              key={e.nickname}
              layout
              className={[
                "flex items-center gap-2 px-3 py-1.5 rounded-md transition",
                isMe ? "element-rank-me text-white" : "text-white/80",
              ].join(" ")}
            >
              <span
                className="tabular-nums text-base font-bold w-5 text-center"
                style={{ color: rankColor(e.rank) }}
              >
                {e.rank}
              </span>
              <span
                className="truncate flex-1 text-base tracking-wide"
                title={e.nickname}
              >
                {e.nickname}
              </span>
              <span className="tabular-nums text-base font-semibold">
                {e.score.toLocaleString()}
              </span>
            </motion.div>
          );
        })}
      </div>
    </div>
  );
}

interface ElementClashGameProps {
  seed: number;
  scheduledStartAt: number;
  myNickname: string;
  liveRanking: RankUpdateMinigamePayload | null;
  finalRanking: RankMinigamePayload | null;
  onScoreChange: (score: number, combo: number) => void;
  onEnd: (finalScore: number) => void;
  /**
   * BE 시계 기준 wall-clock 보정 함수. ElementClashApp이 useServerClock에서 받아 주입.
   * 이 함수의 반환값을 Date.now() 대신 사용하면 클라 PC 시계 표류와 무관하게 동기화됨.
   */
  getServerTime: () => number;
}

export function ElementClashGame({
  seed,
  scheduledStartAt,
  myNickname,
  liveRanking,
  finalRanking,
  onScoreChange,
  onEnd,
  getServerTime,
}: ElementClashGameProps) {
  const [showResultOverlay, setShowResultOverlay] = useState(false);
  const endedRef = useRef(false);

  const handleGameOver = useCallback(
    (finalScore: number) => {
      if (endedRef.current) return;
      endedRef.current = true;
      onEnd(finalScore);
      setShowResultOverlay(true);
    },
    [onEnd],
  );

  // 의도적 no-op: 7s 카운트다운이 끝나도 overlay를 직접 닫지 않는다.
  // BE가 finalizeMatch 후 7s grace를 두고 GAME_INTERMEDIATE_RANK를 보내며,
  // 이 시점에 GamePage가 게임 모듈을 unmount하므로 overlay도 함께 사라진다.
  // FE에서 미리 닫으면 모듈 unmount 직전 보드가 잠깐 노출될 수 있어 그것을 방지.
  const handleResultComplete = useCallback(() => {}, []);

  const {
    board,
    selected,
    score,
    timeLeft,
    combo,
    shakingCells,
    floatingScores,
    processingMatch,
    handleCellClick,
  } = useElementClashGame({
    seed,
    scheduledStartAt,
    onEnd: handleGameOver,
    onScoreChange,
    getServerTime,
  });

  // finalRanking만 사용 — liveRanking은 1s throttle + 마지막 점수 미반영으로 stale.
  // finalRanking 도착 전에는 overlay가 "집계 중" 대기 UI를 표시.
  const overlayParticipants = useMemo<RankingParticipant[]>(() => {
    if (!finalRanking) return [];
    return finalRanking.participants.map((p, i) => ({
      userId: i,
      nickname: p.nickname,
      score: typeof p.score === "string" ? Number(p.score) || 0 : p.score,
      rank: typeof p.rank === "string" ? Number(p.rank) || i + 1 : p.rank,
    }));
  }, [finalRanking]);

  // BE PRIVATE 페이로드의 최상위 rank/score는 본인 정보 — top N 밖이어도 본인 행 표시용.
  const myOverlaySummary = useMemo(() => {
    if (!finalRanking) return null;
    const rank = Number(finalRanking.rank) || 0;
    const score = Number(finalRanking.score) || 0;
    return rank > 0 ? { nickname: myNickname, rank, score } : null;
  }, [finalRanking, myNickname]);

  const renderCell = (cell: Cell, r: number, c: number) => {
    const isSelected = selected?.row === r && selected?.col === c;
    const isShaking = shakingCells.has(cell.id);
    const isMatched = cell.state === "matched";
    const isNew = cell.state === "new";
    const color = ELEMENT_COLORS[cell.element as Element];

    return (
      <motion.button
        key={cell.id}
        layout
        onClick={() => handleCellClick({ row: r, col: c })}
        disabled={processingMatch}
        className={[
          "aspect-square rounded-xl flex items-center justify-center",
          "transition-transform cursor-pointer relative",
          isShaking ? "element-tile-shake" : "",
          isMatched ? "element-tile-pop pointer-events-none" : "",
          isNew ? "element-tile-drop" : "",
        ].join(" ")}
        style={{
          background: isSelected
            ? `radial-gradient(circle, ${color}66 0%, ${color}22 100%)`
            : `radial-gradient(circle, rgba(255,255,255,0.10) 0%, rgba(255,255,255,0.03) 100%)`,
          border: isSelected
            ? `2.5px solid ${color}`
            : "2px solid rgba(255,255,255,0.08)",
          boxShadow: isSelected
            ? `0 0 22px ${color}aa, inset 0 0 18px ${color}55`
            : "inset 0 1px 0 rgba(255,255,255,0.06)",
        }}
        whileHover={!processingMatch ? { scale: 1.06 } : {}}
        whileTap={!processingMatch ? { scale: 0.94 } : {}}
        animate={
          isSelected
            ? {
                scale: [1, 1.05, 1],
                transition: { duration: 1, repeat: Infinity, ease: "easeInOut" },
              }
            : { scale: 1 }
        }
        // layout: 두 셀이 자리를 바꿀 때 새 격자 위치로 부드럽게 슬라이드.
        transition={{
          layout: { type: "spring", stiffness: 200, damping: 26, mass: 0.6 },
          scale: { type: "spring", stiffness: 360, damping: 22, mass: 0.4 },
        }}
      >
        <img
          src={ELEMENT_IMAGES[cell.element as Element]}
          alt=""
          draggable={false}
          loading="eager"
          className="w-[80%] h-[80%] object-contain pointer-events-none select-none"
          style={{
            // 셀 색상 글로우 + 매치 시 brightness 강조. drop-shadow는 PNG 알파에 글로우 효과 줌.
            filter: `drop-shadow(0 2px 4px rgba(0,0,0,0.4)) drop-shadow(0 0 10px ${color}88)${
              isMatched ? " brightness(1.6) saturate(1.4)" : ""
            }`,
            imageRendering: "pixelated",
          }}
        />
        {cell.lineBlock && (
          <>
            {/* 생성 순간 1회 재생되는 다층 폭발 — 셀이 같은 React 노드로 유지되므로 재생성되지 않음.
                flash(화이트아웃) → starburst(8방향 광선) → burst(컬러 링) → stripe(슬라이드인) 순으로 겹침. */}
            <div className="element-line-flash" />
            <div className="element-line-starburst" />
            <div className="element-line-burst" />
            <div
              className={
                cell.lineBlock === "horizontal"
                  ? "element-line-stripe element-line-stripe-h"
                  : "element-line-stripe element-line-stripe-v"
              }
            />
          </>
        )}
      </motion.button>
    );
  };

  return (
    <div className="element-clash-game min-h-full relative p-4 sm:p-6 select-none">
      {/* 실시간 순위 — 우측 상단. 본인 점수도 panel로 강조 표시되므로 점수를 사이드바로 위임. */}
      <div className="absolute right-4 top-4 z-10">
        <RankSidebar
          liveRanking={liveRanking}
          myNickname={myNickname}
          myScore={score}
        />
      </div>

      {/* 보드 + 타이머: 16:9 영역 상단부 정렬(타이머가 위쪽으로 올라가도록). 콤보는 absolute. */}
      <div className="w-full h-full flex items-start justify-center pt-10">
        <div className="w-full max-w-lg mx-auto relative">
          {/* 콤보 — 보드 위쪽 중앙에 absolute. 매치 시에만 punch 애니메이션. */}
          <div className="absolute -top-12 left-1/2 -translate-x-1/2 pointer-events-none z-20">
            <AnimatePresence mode="wait">
              {combo > 1 && (
                <motion.div
                  key={combo}
                  initial={{ scale: 0.3, opacity: 0, rotate: -10 }}
                  animate={{ scale: 1, opacity: 1, rotate: 0 }}
                  exit={{ scale: 0.4, opacity: 0 }}
                  transition={{ type: "spring", stiffness: 380, damping: 14 }}
                  className="font-black text-4xl whitespace-nowrap"
                  style={{
                    color: "#fbbf24",
                    textShadow:
                      "0 0 20px #fbbf24, 0 0 40px #f59e0b, 0 4px 0 rgba(0,0,0,0.4)",
                  }}
                >
                  {combo} COMBO!
                </motion.div>
              )}
            </AnimatePresence>
          </div>

          {/* 타이머 — 진한 컬러 + 검은 외곽선으로 밝은 배경 위에서도 또렷하게. */}
          <div className="mb-10 flex flex-col items-center gap-2">
            <div
              className={`text-3xl font-black tabular-nums ${
                timeLeft <= 10 ? "element-timer-pulse" : ""
              }`}
              style={{
                color:
                  timeLeft <= 10
                    ? "#f87171"
                    : timeLeft <= 20
                      ? "#fbbf24"
                      : "#4ade80",
                // 검은 외곽선(8방향) + 부드러운 그림자 — 비비드 컬러를 받쳐주며 가독성 확보.
                textShadow:
                  "-1.5px -1.5px 0 #000, 1.5px -1.5px 0 #000, -1.5px 1.5px 0 #000, 1.5px 1.5px 0 #000, 0 0 6px rgba(0,0,0,0.75), 0 3px 10px rgba(0,0,0,0.5)",
              }}
            >
              {formatTime(timeLeft)}
            </div>
            <TimerBar timeLeft={timeLeft} />
          </div>

          {/* 보드: conic 회전 네온 보더로 감싸 신비로운 발광. */}
          <div className="element-board-shell">
            <div className="element-board-inner">
              <div
                className="grid p-2.5 gap-1.5 relative"
                style={{
                  gridTemplateColumns: `repeat(${GRID_SIZE}, minmax(0, 1fr))`,
                }}
              >
                {board.map((row, r) =>
                  row.map((cell, c) => renderCell(cell, r, c)),
                )}

                <AnimatePresence>
                  {floatingScores.map((fs) => (
                    <div
                      key={fs.id}
                      className="absolute pointer-events-none font-black text-4xl z-[60]"
                      style={{
                        top: `${((fs.row + 0.5) / GRID_SIZE) * 100}%`,
                        left: `${((fs.col + 0.5) / GRID_SIZE) * 100}%`,
                        transform: "translate(-50%, -50%)",
                        color: "#fde047",
                        textShadow:
                          "0 0 18px #fde047, 0 0 36px #f59e0b, 0 4px 0 rgba(0,0,0,0.45)",
                        animation:
                          "element-score-pop 1s cubic-bezier(0.34, 1.56, 0.64, 1) forwards",
                      }}
                    >
                      +{fs.value}
                    </div>
                  ))}
                </AnimatePresence>
              </div>
            </div>
          </div>

        </div>
      </div>

      {showResultOverlay && (
        <ElementClashResultRanking
          participants={overlayParticipants}
          myNickname={myNickname}
          mySummary={myOverlaySummary}
          isFinal={finalRanking !== null}
          onComplete={handleResultComplete}
        />
      )}
    </div>
  );
}
