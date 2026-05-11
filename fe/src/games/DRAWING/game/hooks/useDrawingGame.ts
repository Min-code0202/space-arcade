import { useCallback, useEffect, useRef, useState } from "react";
import { PROMPT_POOL } from "../data/classes";
import { probToScore } from "../utils/scoring";
import type { GamePhase, Prediction, RoundResult } from "../types";

export const TOTAL_ROUNDS = 5;
export const ROUND_SECONDS = 20;
export const ROUND_RESULT_HOLD_MS = 5000;
/** 게임 만점. 라운드당 100점 × TOTAL_ROUNDS. */
export const MAX_TOTAL_SCORE = TOTAL_ROUNDS * 100;

interface UseDrawingGameOpts {
  onComplete: (totalScore: number, perRound: RoundResult[]) => void;
  ready: boolean;
}

/**
 * 3라운드 state machine + 실시간 prediction + 라운드 동안 max 확률 추적.
 *
 * 점수 정책:
 *   - 라운드 동안 정답 클래스의 max softmax 확률을 maxProb로 추적 (떨어지지 않음).
 *   - 점수 = probToScore(maxProb) — 캡 없이 정확도 그대로 (예: 92% → 92.0점).
 *   - 라운드 끝까지 자유 그리기. 더 잘 그리면 최고점 갱신 — 부모가 maxProb 변화로 시각 효과 트리거.
 *
 * 캔버스 자체는 부모가 관리 — hook은 캔버스를 알지 못함.
 * 부모(DrawingGame)가 stroke 끝날 때마다 predict한 결과를 reportPrediction으로 알림.
 */
export function useDrawingGame({ onComplete, ready }: UseDrawingGameOpts) {
  const [phase, setPhase] = useState<GamePhase>({ kind: "loading" });
  const [secondsLeft, setSecondsLeft] = useState(ROUND_SECONDS);
  const [livePredictions, setLivePredictions] = useState<Prediction[] | null>(null);
  const [livePreview, setLivePreview] = useState<Float32Array | null>(null);
  /** 현재 라운드의 정답 클래스 max 확률. 라운드 시작 시 0으로 reset. */
  const [maxProb, setMaxProb] = useState(0);

  const resultsRef = useRef<RoundResult[]>([]);
  const targetsRef = useRef<string[]>([]);
  // finishRound가 stale closure를 안 가지도록 live state를 ref로 미러.
  const liveRef = useRef({
    predictions: null as Prediction[] | null,
    preview: null as Float32Array | null,
    maxProb: 0,
  });
  liveRef.current = { predictions: livePredictions, preview: livePreview, maxProb };

  // reportPrediction 안에서 현재 phase.target에 접근하려고 ref로 미러.
  const phaseRef = useRef(phase);
  phaseRef.current = phase;

  const onCompleteRef = useRef(onComplete);
  onCompleteRef.current = onComplete;

  // StrictMode가 effect/updater를 두 번 실행해도 중복 동작 안 하도록 가드.
  // initStartedRef: 게임 초기화 1회 보장 (키워드 shuffle/targets 세팅).
  // finishedRoundsRef: 라운드 종료 처리 1회 보장 (resultsRef.push + setTimeout 등록 두 번 방지).
  const initStartedRef = useRef(false);
  const finishedRoundsRef = useRef<Set<number>>(new Set());

  // 게임 시작 — ready=true 도달 1회.
  useEffect(() => {
    if (!ready) return;
    if (phase.kind !== "loading") return;
    if (initStartedRef.current) return;
    initStartedRef.current = true;

    const shuffled = [...PROMPT_POOL].sort(() => Math.random() - 0.5);
    targetsRef.current = shuffled.slice(0, TOTAL_ROUNDS);
    resultsRef.current = [];
    finishedRoundsRef.current = new Set();
    setPhase({
      kind: "round",
      index: 0,
      target: targetsRef.current[0],
      startedAt: Date.now(),
    });
    setSecondsLeft(ROUND_SECONDS);
  }, [ready, phase.kind]);

  // 새 라운드 진입 시 라이브 상태 reset.
  useEffect(() => {
    if (phase.kind !== "round") return;
    setLivePredictions(null);
    setLivePreview(null);
    setMaxProb(0);
  }, [phase.kind === "round" ? phase.index : -1]);

  // 라운드 타이머 — 250ms tick으로 부드러운 게이지 + 0초 시점 finishRound.
  useEffect(() => {
    if (phase.kind !== "round") return;
    setSecondsLeft(ROUND_SECONDS);
    const startedAt = phase.startedAt;
    const tick = window.setInterval(() => {
      const elapsed = (Date.now() - startedAt) / 1000;
      const left = ROUND_SECONDS - elapsed;
      setSecondsLeft(Math.max(0, Math.ceil(left)));
      if (left <= 0) {
        window.clearInterval(tick);
        finishRound();
      }
    }, 250);
    return () => window.clearInterval(tick);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [phase.kind === "round" ? phase.startedAt : null]);

  /**
   * 부모가 stroke 끝났을 때 predict한 결과 보고.
   * livePredictions/preview는 매번 갱신 (AI 멘트는 현재 추측 기준).
   * maxProb는 정답 클래스 확률의 라운드 max — 떨어지지 않음.
   */
  const reportPrediction = useCallback(
    (predictions: Prediction[], preview: Float32Array) => {
      setLivePredictions(predictions);
      setLivePreview(preview);
      const currentPhase = phaseRef.current;
      if (currentPhase.kind !== "round") return;
      const targetPred = predictions.find((p) => p.className === currentPhase.target);
      if (!targetPred) return;
      setMaxProb((prev) => Math.max(prev, targetPred.prob));
    },
    [],
  );

  const finishRound = useCallback(() => {
    // 1) 가드: 현재 phase가 round인 경우에만 처리, 라운드 idx는 한 번만.
    const current = phaseRef.current;
    if (current.kind !== "round") return;
    if (finishedRoundsRef.current.has(current.index)) return;
    finishedRoundsRef.current.add(current.index);

    // 2) side-effect — setPhase updater 안이 아니라 외부에서 한 번만 실행.
    const target = current.target;
    const idx = current.index;
    const live = liveRef.current;
    // 점수 계산:
    //   1) maxProb > 0 → probToScore(maxProb)
    //   2) 그림은 있는데(predictions != null) 정답 클래스 확률이 0 → 최소 1점 위로점
    //   3) 빈 캔버스(predictions == null) → 0점
    let score = live.maxProb > 0 ? probToScore(live.maxProb) : 0;
    if (score === 0 && live.predictions !== null) score = 1;
    const result: RoundResult = {
      target,
      predictions: live.predictions ?? [],
      score,
      preview: live.preview,
    };
    resultsRef.current.push(result);

    // 3) round-result로 전환 — updater 안엔 순수한 값 반환만.
    setPhase({ kind: "round-result", index: idx, result });

    // 4) 다음 라운드 또는 final 전환. dedupe되어 setTimeout도 한 번만 등록됨.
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
  }, []);

  const totalScore = resultsRef.current.reduce((s, r) => s + r.score, 0);
  const currentScore = maxProb > 0 ? probToScore(maxProb) : 0;

  return {
    phase,
    secondsLeft,
    totalScore,
    livePredictions,
    livePreview,
    /** 라운드 동안 정답 클래스 max 확률. 갱신 시점에 시각 효과 트리거 가능. */
    maxProb,
    /** maxProb로부터 derive된 현재 라운드 점수 (떨어지지 않음). */
    currentScore,
    reportPrediction,
  };
}
