import { useCallback, useEffect, useRef, useState } from "react";
import { probToScore } from "../utils/scoring";
import type {
  DrawingEndPayload,
  DrawingRoundClosePayload,
  DrawingRoundRankPayload,
  DrawingStartPayload,
  GamePhase,
  Prediction,
  RoundResult,
} from "../types";

/** 라운드 결과(랭킹 + 표시) 화면 노출 시간. BE가 다음 START broadcast 보내기 전 dwell. */
export const ROUND_RESULT_HOLD_MS = 5000;

// ────────────────────────────────────────────────────────────────────────────
// 표시용 상수 (BE의 DrawingHandler와 미러). RoundHud / FinalView / dev mock이 사용.
// 실제 라운드 진행 timing은 BE의 DRAWING_START 페이로드(durationSeconds, totalRounds)가 권위.
// ────────────────────────────────────────────────────────────────────────────
export const TOTAL_ROUNDS = 5;
export const ROUND_SECONDS = 12;
export const MAX_TOTAL_SCORE = TOTAL_ROUNDS * 100;

interface UseDrawingGameOpts {
  /** BE의 DRAWING_START 페이로드. 라운드 시작 시 새 객체 도착. */
  matchInfo: DrawingStartPayload | null;
  /** BE의 DRAWING_ROUND_CLOSE — 클라가 즉시 점수 제출해야 함. */
  roundClose: DrawingRoundClosePayload | null;
  /** BE의 DRAWING_ROUND_RANK — 라운드 결과 화면 표시용. */
  roundRank: DrawingRoundRankPayload | null;
  /** BE의 DRAWING_END — 최종 누적 랭킹. final phase 진입. */
  endData: DrawingEndPayload | null;
  /** 라운드 종료 시 점수 publish (DRAWING_SUBMIT). 부모가 socket 통한 publish 책임. */
  onSubmitScore: (roundNumber: number, score: number) => void;
  /** 모든 라운드 종료 시 호출 — 셸의 onEnd로 totalScore 전달. */
  onGameOver: (totalScore: number, perRound: RoundResult[]) => void;
  /** 모델 로딩 완료 여부 — false면 phase: loading 유지. */
  ready: boolean;
}

/**
 * BE 이벤트 주도 5라운드 state machine + 실시간 prediction 트래킹.
 *
 * 흐름:
 *   matchInfo(round N) → phase: round (target = matchInfo.target)
 *   roundClose(round N) → onSubmitScore(N, currentScore) publish
 *   roundRank(round N) → phase: round-result (leaderboard from BE)
 *   matchInfo(round N+1) → 다음 round
 *   endData → phase: final + onGameOver
 *
 * 클라 자체 키워드 추첨/타이머는 제거 — BE가 모든 timing 주도.
 * 점수는 라운드별로 부모(DrawingGame)가 stroke마다 reportPrediction으로 알림.
 */
export function useDrawingGame({
  matchInfo,
  roundClose,
  roundRank,
  endData,
  onSubmitScore,
  onGameOver,
  ready,
}: UseDrawingGameOpts) {
  const [phase, setPhase] = useState<GamePhase>({ kind: "loading" });
  const [livePredictions, setLivePredictions] = useState<Prediction[] | null>(null);
  const [livePreview, setLivePreview] = useState<Float32Array | null>(null);
  const [maxProb, setMaxProb] = useState(0);

  const resultsRef = useRef<RoundResult[]>([]);
  /** stale closure 방지용 live state mirror */
  const liveRef = useRef({
    predictions: null as Prediction[] | null,
    preview: null as Float32Array | null,
    maxProb: 0,
    target: "" as string,
  });
  liveRef.current = {
    predictions: livePredictions,
    preview: livePreview,
    maxProb,
    target: phase.kind === "round" ? phase.target : "",
  };

  const phaseRef = useRef(phase);
  phaseRef.current = phase;

  const onSubmitScoreRef = useRef(onSubmitScore);
  onSubmitScoreRef.current = onSubmitScore;
  const onGameOverRef = useRef(onGameOver);
  onGameOverRef.current = onGameOver;

  // matchInfo 도착 → 새 라운드 시작.
  // matchInfo.roundNumber로 dedup (StrictMode/재구독 영향 방지).
  const seenRoundStartRef = useRef<number>(-1);
  useEffect(() => {
    if (!ready || !matchInfo) return;
    if (seenRoundStartRef.current === matchInfo.roundNumber) return;
    seenRoundStartRef.current = matchInfo.roundNumber;

    setLivePredictions(null);
    setLivePreview(null);
    setMaxProb(0);
    setPhase({
      kind: "round",
      index: matchInfo.roundNumber - 1,
      target: matchInfo.target,
      startedAt: matchInfo.playStartsAtEpochMs,
    });
  }, [matchInfo, ready]);

  // roundClose 도착 → 즉시 점수 publish.
  // 같은 roundNumber 중복 처리 방어.
  const submittedRoundsRef = useRef<Set<number>>(new Set());
  useEffect(() => {
    if (!roundClose) return;
    const rn = roundClose.roundNumber;
    if (submittedRoundsRef.current.has(rn)) return;
    submittedRoundsRef.current.add(rn);

    // 현재 maxProb 기준 점수 산정 (라운드 동안의 최고점).
    const score = liveRef.current.maxProb > 0
      ? probToScore(liveRef.current.maxProb)
      : 0;
    // 미제출자 위로점 (그림은 그렸는데 정답 클래스 확률이 0) → 최소 1점.
    const finalScore = score === 0 && liveRef.current.predictions !== null ? 1 : score;
    onSubmitScoreRef.current(rn, finalScore);

    // 로컬 perRound 결과도 적재 (final 화면용).
    const target = liveRef.current.target;
    const result: RoundResult = {
      target,
      predictions: liveRef.current.predictions ?? [],
      score: finalScore,
      preview: liveRef.current.preview,
    };
    resultsRef.current.push(result);
  }, [roundClose]);

  // roundRank 도착 → round-result phase로 전환.
  // 같은 roundNumber 중복 처리 방어.
  const seenRoundRankRef = useRef<number>(-1);
  useEffect(() => {
    if (!roundRank) return;
    if (seenRoundRankRef.current === roundRank.roundNumber) return;
    seenRoundRankRef.current = roundRank.roundNumber;

    // 현재 phase가 round여야만 전환 (시점 미스매치 보호).
    const currentPhase = phaseRef.current;
    if (currentPhase.kind !== "round") return;

    // resultsRef에서 해당 라운드 결과 찾아서 phase에 실어줌.
    const idx = roundRank.roundNumber - 1;
    const result = resultsRef.current[idx];
    if (!result) return;
    setPhase({ kind: "round-result", index: idx, result });
  }, [roundRank]);

  // endData 도착 → final phase + onGameOver 호출.
  // 1회만.
  const endedRef = useRef(false);
  useEffect(() => {
    if (!endData) return;
    if (endedRef.current) return;
    endedRef.current = true;

    // ROUND_RESULT_HOLD_MS 후 final 전환 — 마지막 라운드 결과 노출 시간 확보.
    window.setTimeout(() => {
      const total = resultsRef.current.reduce((s, r) => s + r.score, 0);
      setPhase({ kind: "final" });
      onGameOverRef.current(total, resultsRef.current);
    }, ROUND_RESULT_HOLD_MS);
  }, [endData]);

  /**
   * stroke 끝났을 때 부모가 predict 결과 보고.
   * livePredictions / preview 갱신 + 정답 클래스 max 확률 추적.
   */
  const reportPrediction = useCallback(
    (predictions: Prediction[], preview: Float32Array) => {
      setLivePredictions(predictions);
      setLivePreview(preview);
      const current = phaseRef.current;
      if (current.kind !== "round") return;
      const targetPred = predictions.find((p) => p.className === current.target);
      if (!targetPred) return;
      setMaxProb((prev) => Math.max(prev, targetPred.prob));
    },
    [],
  );

  const totalScore = resultsRef.current.reduce((s, r) => s + r.score, 0);
  const currentScore = maxProb > 0 ? probToScore(maxProb) : 0;

  return {
    phase,
    /** 라운드 진행 중에만 의미 있는 카운트다운(초). matchInfo의 playEndsAt 기준. 부모(DrawingGame)가 직접 계산해도 OK. */
    livePredictions,
    livePreview,
    maxProb,
    currentScore,
    totalScore,
    reportPrediction,
  };
}
