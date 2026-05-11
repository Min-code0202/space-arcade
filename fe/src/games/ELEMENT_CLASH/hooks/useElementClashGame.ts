// 원본 Pang-Finder useGame.ts를 Shell 환경에 맞춰 어댑트한 버전.
// 변경점:
//  - phase 'menu'/'over' 제거 (Shell이 슬롯/포탈/결과 화면을 담당)
//  - localStorage highScore 제거 (Shell의 누적 점수 시스템과 충돌)
//  - 60초 카운트다운을 로컬 setInterval 대신 server-synced(scheduledStartAt 기반) 시간으로 계산
//  - onScoreChange 콜백으로 score/combo 변화를 ShellAdapter에 전달 (1s throttled BE publish용)
//  - onEnd 콜백으로 게임 종료 시 final score 전달
import { useState, useEffect, useCallback, useRef } from "react";
import { playSfx } from "../lib/audio";
import {
  ELEMENTS,
  GRID_SIZE,
  GAME_DURATION,
  type Element,
} from "../assets";

export type Cell = {
  element: Element;
  id: string;
  state: "idle" | "selected" | "matched" | "new";
};

export type Position = { row: number; col: number };

let idCounter = 0;
function makeId() {
  return `cell-${++idCounter}`;
}

function randomElement(rng: () => number): Element {
  return ELEMENTS[Math.floor(rng() * ELEMENTS.length)];
}

function makeCell(element: Element): Cell {
  return { element, id: makeId(), state: "idle" };
}

function hasInitialMatch(board: Cell[][]): boolean {
  for (let r = 0; r < GRID_SIZE; r++) {
    for (let c = 0; c < GRID_SIZE; c++) {
      const a = board[r][c].element;
      if (
        c >= 2 &&
        board[r][c - 1].element === a &&
        board[r][c - 2].element === a
      )
        return true;
      if (
        r >= 2 &&
        board[r - 1][c].element === a &&
        board[r - 2][c].element === a
      )
        return true;
    }
  }
  return false;
}

function createBoard(rng: () => number): Cell[][] {
  let board: Cell[][];
  do {
    board = Array.from({ length: GRID_SIZE }, () =>
      Array.from({ length: GRID_SIZE }, () => makeCell(randomElement(rng))),
    );
  } while (hasInitialMatch(board));
  return board;
}

function findMatches(board: Cell[][]): Set<string> {
  const matched = new Set<string>();
  for (let r = 0; r < GRID_SIZE; r++) {
    for (let c = 0; c < GRID_SIZE - 2; c++) {
      const a = board[r][c].element;
      if (
        board[r][c + 1].element === a &&
        board[r][c + 2].element === a
      ) {
        let end = c + 2;
        while (end + 1 < GRID_SIZE && board[r][end + 1].element === a) end++;
        for (let k = c; k <= end; k++) matched.add(board[r][k].id);
      }
    }
  }
  for (let c = 0; c < GRID_SIZE; c++) {
    for (let r = 0; r < GRID_SIZE - 2; r++) {
      const a = board[r][c].element;
      if (
        board[r + 1][c].element === a &&
        board[r + 2][c].element === a
      ) {
        let end = r + 2;
        while (end + 1 < GRID_SIZE && board[end + 1][c].element === a) end++;
        for (let k = r; k <= end; k++) matched.add(board[k][c].id);
      }
    }
  }
  return matched;
}

function isAdjacent(a: Position, b: Position) {
  return Math.abs(a.row - b.row) + Math.abs(a.col - b.col) === 1;
}

// 시드 기반 LCG — BE seed로 모든 클라이언트가 동일 보드를 받도록.
function createRng(seed: number): () => number {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 0x100000000;
  };
}

interface UseElementClashGameOpts {
  /** BE에서 받은 매치 시드 (모든 클라 동일 보드) */
  seed: number;
  /** 게임플레이가 실제 시작되는 epoch ms */
  scheduledStartAt: number;
  /** 게임 종료 시 final score 전달 */
  onEnd: (finalScore: number) => void;
  /** score/combo 변화 시 호출 — ShellAdapter가 throttled BE publish용으로 활용 */
  onScoreChange?: (score: number, combo: number) => void;
  /**
   * BE 시계 기준 wall-clock 보정 함수. ElementClashApp이 useServerClock에서 받아 주입.
   * 미주입 시 Date.now() fallback. 카운트다운 시점 비교에 사용.
   */
  getServerTime?: () => number;
}

export function useElementClashGame({
  seed,
  scheduledStartAt,
  onEnd,
  onScoreChange,
  getServerTime,
}: UseElementClashGameOpts) {
  const rngRef = useRef<() => number>(createRng(seed));
  const [board, setBoard] = useState<Cell[][]>(() => createBoard(rngRef.current));
  const [selected, setSelected] = useState<Position | null>(null);
  const [score, setScore] = useState(0);
  const [combo, setCombo] = useState(0);
  const [timeLeft, setTimeLeft] = useState(GAME_DURATION);
  const [shakingCells, setShakingCells] = useState<Set<string>>(new Set());
  const [processingMatch, setProcessingMatch] = useState(false);
  const [floatingScores, setFloatingScores] = useState<
    { id: string; value: number; row: number; col: number }[]
  >([]);

  const endedRef = useRef(false);
  const scoreRef = useRef(0);

  // 점수/콤보 변화를 외부에 알림 (state setter 다음 렌더에서 항상 1회만 호출)
  useEffect(() => {
    scoreRef.current = score;
    onScoreChange?.(score, combo);
  }, [score, combo, onScoreChange]);

  // server-synced 카운트다운 — scheduledStartAt 기준으로 매 tick에 잔여 시간 재계산.
  // BE 시계 기준 보정(getServerTime)이 있으면 그걸 사용해 클라 PC 시계 표류 무관.
  // setTimeout 대신 setInterval(200ms)로 드리프트 누적 방지.
  useEffect(() => {
    const nowFn = getServerTime ?? Date.now;
    const tick = () => {
      const elapsedMs = nowFn() - scheduledStartAt;
      const remainingSec = Math.max(
        0,
        Math.ceil((GAME_DURATION * 1000 - elapsedMs) / 1000),
      );
      setTimeLeft(remainingSec);
      if (remainingSec <= 0 && !endedRef.current) {
        endedRef.current = true;
        onEnd(scoreRef.current);
      }
    };
    tick();
    const id = window.setInterval(tick, 200);
    return () => window.clearInterval(id);
  }, [scheduledStartAt, onEnd, getServerTime]);

  const processMatches = useCallback(
    (
      currentBoard: Cell[][],
      currentCombo: number,
    ): Promise<{
      finalBoard: Cell[][];
      addedScore: number;
      newCombo: number;
    }> => {
      return new Promise((resolve) => {
        const matched = findMatches(currentBoard);
        if (matched.size === 0) {
          resolve({
            finalBoard: currentBoard,
            addedScore: 0,
            newCombo: currentCombo,
          });
          return;
        }

        const matchCount = matched.size;
        const comboMultiplier = 1 + currentCombo * 0.5;
        const baseScore = matchCount * 100;
        const addedScore = Math.round(baseScore * comboMultiplier);

        // 매치/콤보 효과음. currentCombo는 처음 매치 때 0, 연쇄(체인) 시 1, 2, ...
        // 첫 매치는 'match', 연쇄는 'combo'(반짝).
        playSfx(currentCombo === 0 ? "match" : "combo");

        const positions: { row: number; col: number }[] = [];
        for (let r = 0; r < GRID_SIZE; r++) {
          for (let c = 0; c < GRID_SIZE; c++) {
            if (matched.has(currentBoard[r][c].id)) {
              positions.push({ row: r, col: c });
            }
          }
        }

        const floatId = `float-${Date.now()}-${Math.random()}`;
        if (positions.length > 0) {
          const mid = positions[Math.floor(positions.length / 2)];
          setFloatingScores((prev) => [
            ...prev,
            { id: floatId, value: addedScore, row: mid.row, col: mid.col },
          ]);
          setTimeout(() => {
            setFloatingScores((prev) => prev.filter((f) => f.id !== floatId));
          }, 900);
        }

        const popped = currentBoard.map((row) =>
          row.map((cell) => ({
            ...cell,
            state: matched.has(cell.id) ? ("matched" as const) : cell.state,
          })),
        );
        setBoard(popped);

        setTimeout(() => {
          const dropped: Cell[][] = Array.from({ length: GRID_SIZE }, () =>
            Array(GRID_SIZE).fill(null),
          );
          for (let c = 0; c < GRID_SIZE; c++) {
            let writeRow = GRID_SIZE - 1;
            for (let r = GRID_SIZE - 1; r >= 0; r--) {
              if (!matched.has(currentBoard[r][c].id)) {
                dropped[writeRow][c] = {
                  ...currentBoard[r][c],
                  state: "idle",
                };
                writeRow--;
              }
            }
            for (let r = writeRow; r >= 0; r--) {
              dropped[r][c] = {
                ...makeCell(randomElement(rngRef.current)),
                state: "new",
              };
            }
          }
          setBoard(dropped);

          setTimeout(() => {
            const cleared = dropped.map((row) =>
              row.map((cell) => ({ ...cell, state: "idle" as const })),
            );
            const newCombo = currentCombo + 1;
            setCombo(newCombo);

            processMatches(cleared, newCombo).then(
              ({
                finalBoard,
                addedScore: chainScore,
                newCombo: chainCombo,
              }) => {
                resolve({
                  finalBoard,
                  addedScore: addedScore + chainScore,
                  newCombo: chainCombo,
                });
              },
            );
          }, 450);
        }, 380);
      });
    },
    [],
  );

  const handleCellClick = useCallback(
    (pos: Position) => {
      if (processingMatch || endedRef.current) return;

      setBoard((prev) => {
        if (!selected) {
          const next = prev.map((row, r) =>
            row.map((cell, c) => ({
              ...cell,
              state:
                r === pos.row && c === pos.col
                  ? ("selected" as const)
                  : ("idle" as const),
            })),
          );
          setSelected(pos);
          return next;
        }

        if (selected.row === pos.row && selected.col === pos.col) {
          const next = prev.map((row) =>
            row.map((cell) => ({ ...cell, state: "idle" as const })),
          );
          setSelected(null);
          return next;
        }

        if (!isAdjacent(selected, pos)) {
          const next = prev.map((row, r) =>
            row.map((cell, c) => ({
              ...cell,
              state:
                r === pos.row && c === pos.col
                  ? ("selected" as const)
                  : ("idle" as const),
            })),
          );
          setSelected(pos);
          return next;
        }

        const swapped = prev.map((row) =>
          row.map((cell) => ({ ...cell, state: "idle" as const })),
        );
        const tmp = swapped[selected.row][selected.col];
        swapped[selected.row][selected.col] =
          swapped[pos.row][pos.col];
        swapped[pos.row][pos.col] = tmp;

        const matches = findMatches(swapped);
        if (matches.size === 0) {
          const ids = new Set([
            prev[selected.row][selected.col].id,
            prev[pos.row][pos.col].id,
          ]);
          setShakingCells(ids);
          setTimeout(() => setShakingCells(new Set()), 450);
          // 잘못된 스왑 효과음
          playSfx("error");
          const reverted = prev.map((row) =>
            row.map((cell) => ({ ...cell, state: "idle" as const })),
          );
          setSelected(null);
          return reverted;
        }

        setSelected(null);
        setProcessingMatch(true);

        setBoard(swapped);
        // 스왑 애니메이션(layoutId spring) 시각적으로 보이도록 살짝 지연 후 매치 처리.
        setTimeout(() => {
          processMatches(swapped, combo).then(({ finalBoard, addedScore }) => {
            setBoard(finalBoard);
            setScore((s) => s + addedScore);
            setCombo(0);
            setProcessingMatch(false);
          });
        }, 220);

        return swapped;
      });
    },
    [selected, processingMatch, combo, processMatches],
  );

  return {
    board,
    selected,
    score,
    combo,
    timeLeft,
    shakingCells,
    floatingScores,
    processingMatch,
    handleCellClick,
  };
}
