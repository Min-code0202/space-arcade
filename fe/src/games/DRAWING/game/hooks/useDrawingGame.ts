import { useCallback, useEffect, useRef, useState } from "react";
import { PROMPT_POOL } from "../data/classes";
import { probToScore } from "../utils/scoring";
import type { GamePhase, Prediction, RoundResult } from "../types";

export const TOTAL_ROUNDS = 3;
export const ROUND_SECONDS = 30;
export const ROUND_RESULT_HOLD_MS = 5000;

interface UseDrawingGameOpts {
  /** 라운드 시간 종료 시 호출 — 현재 캔버스를 AI에 넘겨 예측 받음. */
  evaluate: () => Promise<{ predictions: Prediction[]; preview: Float32Array } | null>;
  /** 모든 라운드 종료 시 호출 — 최종 점수를 셸에 제출. */
  onComplete: (totalScore: number, perRound: RoundResult[]) => void;
  /** 게임 시작 가능해진 시점 (모델 로딩 완료 등) */
  ready: boolean;
}

/**
 * 3라운드 state machine.
 *
 * 흐름:
 *   ready=true 되면 → 1라운드 시작 (인트로 단계 없이 곧장 round 1)
 *   각 라운드 30초 후 → 자동 evaluate 호출 → round-result (5초) → 다음 라운드 또는 final
 *
 * 라운드 시작 시점에 PROMPT_POOL에서 중복 없이 3개 키워드 미리 뽑아 둠.
 */
export function useDrawingGame({ evaluate, onComplete, ready }: UseDrawingGameOpts) {
  const [phase, setPhase] = useState<GamePhase>({ kind: "loading" });
  const [secondsLeft, setSecondsLeft] = useState(ROUND_SECONDS);
  const resultsRef = useRef<RoundResult[]>([]);
  const targetsRef = useRef<string[]>([]);
  // evaluate 가 mount 시점 props에 캡처되어 stale 되지 않도록 ref로 보관.
  const evaluateRef = useRef(evaluate);
  evaluateRef.current = evaluate;
  const onCompleteRef = useRef(onComplete);
  onCompleteRef.current = onComplete;

  // 게임 시작 — ready=true가 되는 시점 1회.
  useEffect(() => {
    if (!ready) return;
    if (phase.kind !== "loading") return;
    // 키워드 3개 중복 없이 뽑기
    const shuffled = [...PROMPT_POOL].sort(() => Math.random() - 0.5);
    targetsRef.current = shuffled.slice(0, TOTAL_ROUNDS);
    resultsRef.current = [];
    setPhase({
      kind: "round",
      index: 0,
      target: targetsRef.current[0],
      startedAt: Date.now(),
    });
    setSecondsLeft(ROUND_SECONDS);
  }, [ready, phase.kind]);

  // 라운드 진행 — 1초마다 카운트다운, 0 도달 시 evaluate.
  useEffect(() => {
    if (phase.kind !== "round") return;
    setSecondsLeft(ROUND_SECONDS);
    const startedAt = phase.startedAt;

    const tick = window.setInterval(() => {
      const elapsed = Math.floor((Date.now() - startedAt) / 1000);
      const left = ROUND_SECONDS - elapsed;
      setSecondsLeft(Math.max(0, left));
      if (left <= 0) {
        window.clearInterval(tick);
        finishRound();
      }
    }, 250);

    return () => window.clearInterval(tick);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [phase.kind === "round" ? phase.startedAt : null]);

  const finishRound = useCallback(async () => {
    if (phase.kind !== "round") return;
    const target = phase.target;
    const idx = phase.index;
    const evalResult = await evaluateRef.current();

    let result: RoundResult;
    if (!evalResult) {
      // 빈 캔버스 또는 모델 에러 → 0점
      result = { target, predictions: [], score: 0, preview: null };
    } else {
      const targetPred = evalResult.predictions.find((p) => p.className === target);
      const score = targetPred ? probToScore(targetPred.prob) : 0;
      result = {
        target,
        predictions: evalResult.predictions,
        score,
        preview: evalResult.preview,
      };
    }
    resultsRef.current.push(result);
    setPhase({ kind: "round-result", index: idx, result });

    // 5초 후 다음 라운드 또는 final
    window.setTimeout(() => {
      const nextIdx = idx + 1;
      if (nextIdx >= TOTAL_ROUNDS) {
        const total = resultsRef.current.reduce((s, r) => s + r.score, 0);
        setPhase({ kind: "final" });
        onCompleteRef.current(total, resultsRef.current);
        return;
      }
      setPhase({
        kind: "round",
        index: nextIdx,
        target: targetsRef.current[nextIdx],
        startedAt: Date.now(),
      });
    }, ROUND_RESULT_HOLD_MS);
  }, [phase]);

  return {
    phase,
    secondsLeft,
    /** 누적 점수 (현재 라운드 진행 중에도 직전 라운드까지의 합 반환) */
    totalScore: resultsRef.current.reduce((s, r) => s + r.score, 0),
  };
}
