import { useEffect, useRef, useState } from "react";

import { HAMMER_MISS_EVENT, type HammerMissEventDetail } from "./HammerCursor";
import type { CharacterType, Point } from "../types/game";

export const FLOATING_SCORE_EVENT = "floating-score:show";

export interface FloatingScoreEventDetail {
  type: CharacterType;
  point: Point;
  combo: number;
  scoreDelta: number;
  isGolden: boolean;
}

type FloatingScoreTone = "good" | "bad";
type ComboTone = "yellow" | "orange" | "pink" | "mint";

type FloatingScore = {
  id: number;
  value: number;
  combo: number;
  comboTone: ComboTone;
  x: number;
  y: number;
  tone: FloatingScoreTone;
  stage: "enter" | "active" | "exit";
  isGolden: boolean;
};

type MissPuff = {
  id: number;
  x: number;
  y: number;
};

const MISS_PUFF_REMOVE_MS = 620;
const COMBO_TONES: ComboTone[] = ["yellow", "orange", "pink", "mint"];
const FLOATING_SCORE_EXIT_DELAY_MS = 620;
const FLOATING_SCORE_REMOVE_DELAY_MS = 1_260;
const FLOATING_SCORE_TRANSITION_CLASS =
  "transition-all duration-[420ms] ease-out";
const COMBO_TRANSITION_CLASS = "transition-all duration-[680ms] ease-out";

const COMBO_TONE_STYLES: Record<
  ComboTone,
  {
    labelClass: string;
    labelShadow: string;
    valueClass: string;
    valueShadow: string;
  }
> = {
  yellow: {
    labelClass: "text-[#fff1a8]",
    labelShadow:
      "-1px 0 0 rgba(122, 87, 20, 0.92), 0 1px 0 rgba(122, 87, 20, 0.92), 0 5px 10px rgba(59, 40, 8, 0.26)",
    valueClass: "text-[#ffe16b]",
    valueShadow:
      "-2px 0 0 rgba(135, 96, 17, 0.92), 0 2px 0 rgba(135, 96, 17, 0.92), 0 8px 16px rgba(64, 44, 8, 0.28)",
  },
  orange: {
    labelClass: "text-[#ffd3a1]",
    labelShadow:
      "-1px 0 0 rgba(135, 67, 21, 0.92), 0 1px 0 rgba(135, 67, 21, 0.92), 0 5px 10px rgba(63, 28, 10, 0.26)",
    valueClass: "text-[#ffae68]",
    valueShadow:
      "-2px 0 0 rgba(148, 73, 20, 0.92), 0 2px 0 rgba(148, 73, 20, 0.92), 0 8px 16px rgba(68, 30, 9, 0.28)",
  },
  pink: {
    labelClass: "text-[#ffd0e5]",
    labelShadow:
      "-1px 0 0 rgba(124, 42, 86, 0.92), 0 1px 0 rgba(124, 42, 86, 0.92), 0 5px 10px rgba(58, 16, 39, 0.26)",
    valueClass: "text-[#ff9ac8]",
    valueShadow:
      "-2px 0 0 rgba(138, 38, 95, 0.92), 0 2px 0 rgba(138, 38, 95, 0.92), 0 8px 16px rgba(63, 16, 42, 0.28)",
  },
  mint: {
    labelClass: "text-[#c7ffe8]",
    labelShadow:
      "-1px 0 0 rgba(22, 84, 59, 0.92), 0 1px 0 rgba(22, 84, 59, 0.92), 0 5px 10px rgba(10, 38, 27, 0.26)",
    valueClass: "text-[#8ff6cb]",
    valueShadow:
      "-2px 0 0 rgba(24, 93, 63, 0.92), 0 2px 0 rgba(24, 93, 63, 0.92), 0 8px 16px rgba(12, 44, 31, 0.28)",
  },
};

function pickRandomComboTone() {
  return COMBO_TONES[Math.floor(Math.random() * COMBO_TONES.length)];
}

export function FloatingEffects() {
  const [floatingScores, setFloatingScores] = useState<FloatingScore[]>([]);
  const [missPuffs, setMissPuffs] = useState<MissPuff[]>([]);
  const floatingScoreIdRef = useRef(0);
  const floatingScoreTimersRef = useRef<number[]>([]);
  const floatingScoreFramesRef = useRef<number[]>([]);
  const missPuffIdRef = useRef(0);
  const missPuffTimersRef = useRef<number[]>([]);
  const rootRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    // 이벤트 좌표(detail.x/y, detail.point)는 mousedown event.clientX/Y 기반 viewport px.
    // FloatingEffects가 absolute로 부모(carrot-raid-root) 기준에 그려지므로
    // 컨테이너 bounds를 빼서 부모 기준 상대좌표로 변환한다.
    function toLocal(clientX: number, clientY: number): Point {
      const rect = rootRef.current?.getBoundingClientRect();
      return {
        x: rect ? clientX - rect.left : clientX,
        y: rect ? clientY - rect.top : clientY,
      };
    }

    function handleScore(event: Event) {
      const customEvent = event as CustomEvent<FloatingScoreEventDetail>;
      const detail = customEvent.detail;
      if (!detail) {
        return;
      }
      const id = floatingScoreIdRef.current++;
      const tone: FloatingScoreTone = detail.type === "rabbit" ? "good" : "bad";
      const comboTone = pickRandomComboTone();
      const local = toLocal(detail.point.x, detail.point.y);

      setFloatingScores((current) => [
        ...current,
        {
          id,
          value: detail.scoreDelta,
          combo: detail.combo,
          comboTone,
          x: local.x,
          y: local.y,
          tone,
          stage: "enter",
          isGolden: detail.isGolden,
        },
      ]);

      const activateFrame = window.requestAnimationFrame(() => {
        setFloatingScores((current) =>
          current.map((item) =>
            item.id === id ? { ...item, stage: "active" } : item,
          ),
        );
      });
      floatingScoreFramesRef.current.push(activateFrame);

      const exitTimer = window.setTimeout(() => {
        setFloatingScores((current) =>
          current.map((item) =>
            item.id === id ? { ...item, stage: "exit" } : item,
          ),
        );
      }, FLOATING_SCORE_EXIT_DELAY_MS);

      const removeTimer = window.setTimeout(() => {
        setFloatingScores((current) =>
          current.filter((item) => item.id !== id),
        );
      }, FLOATING_SCORE_REMOVE_DELAY_MS);

      floatingScoreTimersRef.current.push(exitTimer, removeTimer);
    }

    function handleMiss(event: Event) {
      const customEvent = event as CustomEvent<HammerMissEventDetail>;
      if (!customEvent.detail) {
        return;
      }
      const id = missPuffIdRef.current++;
      const local = toLocal(customEvent.detail.x, customEvent.detail.y);
      setMissPuffs((current) => [
        ...current,
        {
          id,
          x: local.x,
          y: local.y,
        },
      ]);

      const removeTimer = window.setTimeout(() => {
        setMissPuffs((current) => current.filter((puff) => puff.id !== id));
      }, MISS_PUFF_REMOVE_MS);
      missPuffTimersRef.current.push(removeTimer);
    }

    window.addEventListener(FLOATING_SCORE_EVENT, handleScore);
    window.addEventListener(HAMMER_MISS_EVENT, handleMiss);
    return () => {
      window.removeEventListener(FLOATING_SCORE_EVENT, handleScore);
      window.removeEventListener(HAMMER_MISS_EVENT, handleMiss);
    };
  }, []);

  useEffect(() => {
    const timers = floatingScoreTimersRef.current;
    const frames = floatingScoreFramesRef.current;
    const missTimers = missPuffTimersRef.current;
    return () => {
      timers.forEach((timerId) => {
        window.clearTimeout(timerId);
      });
      frames.forEach((frameId) => {
        window.cancelAnimationFrame(frameId);
      });
      missTimers.forEach((timerId) => {
        window.clearTimeout(timerId);
      });
    };
  }, []);

  return (
    <div ref={rootRef} className="pointer-events-none absolute inset-0 z-[1000]">
      {missPuffs.map((puff) => (
        <div
          key={puff.id}
          aria-hidden="true"
          className="pointer-events-none absolute"
          style={{
            left: puff.x,
            top: puff.y,
            width: 58,
            height: 58,
            borderRadius: "9999px",
            border: "3px dashed rgba(210, 180, 130, 0.85)",
            boxShadow: "0 0 0 1px rgba(120, 90, 50, 0.18)",
            animation:
              "hammerMissBonk 440ms cubic-bezier(0.2, 0.85, 0.3, 1) 1 forwards",
          }}
        />
      ))}
      {floatingScores.map((item) => {
        const comboToneStyle = COMBO_TONE_STYLES[item.comboTone];
        const scoreStageClass =
          item.stage === "enter"
            ? "translate-y-1 scale-75 opacity-0"
            : item.stage === "active"
              ? "-translate-y-6 scale-100 opacity-100"
              : "-translate-y-12 scale-[1.08] opacity-0";

        const comboStageClass =
          item.stage === "enter"
            ? "translate-x-0 translate-y-2 scale-90 opacity-0"
            : item.stage === "active"
              ? "translate-x-4 -translate-y-2 scale-100 opacity-100"
              : "translate-x-8 -translate-y-7 scale-[1.04] opacity-0";

        const burstSize = item.isGolden ? 80 : 60;
        const shockwaveGradient = item.isGolden
          ? "radial-gradient(circle, transparent 0 38%, rgba(255,225,120,0.9) 41% 50%, transparent 53% 100%)"
          : item.tone === "good"
            ? "radial-gradient(circle, transparent 0 38%, rgba(200,160,100,0.85) 41% 50%, transparent 53% 100%)"
            : "radial-gradient(circle, transparent 0 38%, rgba(190,80,70,0.85) 41% 50%, transparent 53% 100%)";
        const sparkleRadius = item.isGolden ? 44 : 32;
        const sparkleDotSize = item.isGolden ? 7 : 5;
        const sparkleColor = item.isGolden
          ? "rgba(255, 240, 120, 0.98)"
          : item.tone === "good"
            ? "rgba(255, 220, 150, 0.95)"
            : "rgba(255, 150, 130, 0.95)";
        const sparkleFaintColor = item.isGolden
          ? "rgba(255, 230, 110, 0.82)"
          : item.tone === "good"
            ? "rgba(255, 200, 130, 0.78)"
            : "rgba(255, 130, 110, 0.78)";
        const sparkleFarRadius = Math.round(sparkleRadius * 1.35);
        const sparkleBoxShadow = [
          `${sparkleRadius}px 0 0 ${sparkleColor}`,
          `-${sparkleRadius}px 0 0 ${sparkleColor}`,
          `0 ${sparkleRadius}px 0 ${sparkleColor}`,
          `0 -${sparkleRadius}px 0 ${sparkleColor}`,
          `${sparkleFarRadius}px ${sparkleFarRadius}px 0 -1px ${sparkleFaintColor}`,
          `-${sparkleFarRadius}px ${sparkleFarRadius}px 0 -1px ${sparkleFaintColor}`,
          `${sparkleFarRadius}px -${sparkleFarRadius}px 0 -1px ${sparkleFaintColor}`,
          `-${sparkleFarRadius}px -${sparkleFarRadius}px 0 -1px ${sparkleFaintColor}`,
        ].join(", ");

        return (
          <div key={item.id} className="absolute left-0 top-0">
            <div
              aria-hidden="true"
              className="pointer-events-none absolute"
              style={{
                left: item.x,
                top: item.y,
                width: burstSize * 1.2,
                height: burstSize * 1.2,
                borderRadius: "9999px",
                background: shockwaveGradient,
                animation: item.isGolden
                  ? "hammerImpactShockwave 360ms cubic-bezier(0.12, 0.9, 0.3, 1) 1 forwards"
                  : "hammerImpactShockwave 300ms cubic-bezier(0.12, 0.9, 0.3, 1) 1 forwards",
              }}
            />
            <div
              aria-hidden="true"
              className="pointer-events-none absolute"
              style={{
                left: item.x,
                top: item.y,
                width: sparkleDotSize,
                height: sparkleDotSize,
                borderRadius: "9999px",
                background: "transparent",
                boxShadow: sparkleBoxShadow,
                animation: item.isGolden
                  ? "hammerImpactSparkle 540ms cubic-bezier(0.2, 0.8, 0.32, 1) 1 forwards"
                  : "hammerImpactSparkle 420ms cubic-bezier(0.2, 0.8, 0.32, 1) 1 forwards",
              }}
            />
            <div
              className={[
                "absolute left-0 top-0 -translate-x-1/2 text-center tracking-[0.02em]",
                FLOATING_SCORE_TRANSITION_CLASS,
                scoreStageClass,
              ].join(" ")}
              style={{
                left: item.x,
                top: item.y,
              }}
            >
              <div
                className={[
                  "leading-none",
                  item.isGolden
                    ? "text-[1.9rem] font-black text-[#fff1a0]"
                    : [
                        "text-[1.55rem]",
                        item.tone === "good"
                          ? "text-[#ffe3a8]"
                          : "text-[#ff5f57]",
                      ].join(" "),
                ].join(" ")}
                style={{
                  textShadow: item.isGolden
                    ? "-3px 0 0 rgba(120, 70, 0, 0.95), 0 3px 0 rgba(120, 70, 0, 0.95), 3px 0 0 rgba(120, 70, 0, 0.95), 0 0 24px rgba(255, 220, 80, 0.9), 0 10px 22px rgba(76, 44, 0, 0.4)"
                    : item.tone === "good"
                      ? "-2px 0 0 rgba(115, 58, 18, 0.9), 0 2px 0 rgba(115, 58, 18, 0.9), 0 8px 18px rgba(59, 27, 8, 0.3)"
                      : "-2px 0 0 rgba(146, 24, 24, 0.94), 0 2px 0 rgba(146, 24, 24, 0.94), 0 8px 18px rgba(88, 16, 16, 0.34)",
                }}
              >
                {item.value > 0 ? `+${item.value}` : item.value}
              </div>
            </div>

            {item.combo > 0 ? (
              <div
                className={[
                  "absolute left-0 top-0 whitespace-nowrap",
                  COMBO_TRANSITION_CLASS,
                  comboStageClass,
                ].join(" ")}
                style={{
                  left: item.x + 34,
                  top: item.y - 10,
                }}
              >
                <div
                  className={[
                    "text-[0.72rem] uppercase tracking-[0.24em]",
                    comboToneStyle.labelClass,
                  ].join(" ")}
                  style={{
                    textShadow: comboToneStyle.labelShadow,
                  }}
                >
                  Combo
                </div>
                <div
                  className={[
                    "mt-0.5 text-[1.8rem] leading-none",
                    comboToneStyle.valueClass,
                  ].join(" ")}
                  style={{
                    textShadow: comboToneStyle.valueShadow,
                  }}
                >
                  x{item.combo}
                </div>
              </div>
            ) : null}
          </div>
        );
      })}
    </div>
  );
}
