import { useEffect, useRef, useState } from "react";
import type * as tf from "@tensorflow/tfjs";
import { CLASSES } from "../data/classes";
import { loadDrawingModel } from "../utils/loadModel";
import { preprocessCanvas } from "../utils/preprocess";
import type { Prediction } from "../types";

type State =
  | { kind: "loading" }
  | { kind: "ready" }
  | { kind: "error"; message: string };

/**
 * TF.js 모델 lazy load + 추론 wrapper.
 *
 * 모델 fetch는 mount 시 1회. predict()는 호출자가 캔버스를 넘기면
 * 전처리 + 추론 + 정렬된 Top-K 반환.
 */
export function useDrawingModel(baseUrl: string) {
  const [state, setState] = useState<State>({ kind: "loading" });
  const modelRef = useRef<tf.LayersModel | null>(null);

  useEffect(() => {
    let cancelled = false;
    loadDrawingModel(baseUrl)
      .then((m) => {
        if (cancelled) {
          m.dispose();
          return;
        }
        modelRef.current = m;
        const outputClassCount = m.outputs[0].shape.at(-1);
        if (outputClassCount !== CLASSES.length) {
          setState({
            kind: "error",
            message: `클래스 개수 불일치 (모델: ${outputClassCount}, 코드: ${CLASSES.length})`,
          });
          return;
        }
        setState({ kind: "ready" });
      })
      .catch((err) => {
        console.error("[DRAWING] model load failed", err);
        if (!cancelled) setState({ kind: "error", message: "모델 로드 실패" });
      });
    return () => {
      cancelled = true;
      modelRef.current?.dispose();
      modelRef.current = null;
    };
  }, [baseUrl]);

  /**
   * 캔버스로부터 Top-K 예측 + AI가 본 28×28 미리보기 반환.
   * 빈 캔버스면 null.
   */
  const predict = async (
    canvas: HTMLCanvasElement,
    topK = 5,
  ): Promise<{ predictions: Prediction[]; preview: Float32Array } | null> => {
    const model = modelRef.current;
    if (!model) return null;
    const result = preprocessCanvas(canvas);
    if (!result) return null;

    const out = model.predict(result.tensor) as tf.Tensor;
    const probs = await out.data();
    out.dispose();
    result.tensor.dispose();

    const ranked: Prediction[] = Array.from(probs)
      .map((prob, i) => ({ className: CLASSES[i], prob }))
      .sort((a, b) => b.prob - a.prob)
      .slice(0, topK);

    return { predictions: ranked, preview: result.preview };
  };

  return { state, predict };
}
