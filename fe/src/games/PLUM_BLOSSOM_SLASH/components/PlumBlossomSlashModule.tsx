import { useEffect, useRef } from "react";
import {
  PlumBlossomSlashHud,
  PlumBlossomSlashInfo,
  PlumBlossomSlashOverlays,
  PlumBlossomSlashRanking,
} from "./PlumBlossomSlashPanels";
import { PLUM_BLOSSOM_ASSETS } from "../assets";
import { PlumBlossomSlashScene } from "./PlumBlossomSlashScene";
import { usePlumBlossomSlashGame } from "../hooks/usePlumBlossomSlashGame";
import type {
  PlumBlossomSlashModuleProps,
  PlumBlossomSlashResult,
} from "../types";

export function PlumBlossomSlashModule(props: PlumBlossomSlashModuleProps) {
  const renderTickRef = useRef<(() => void) | null>(null);
  const playerName = props.playerName ?? "나";
  // getServerTime은 ...props로 usePlumBlossomSlashGame에 전달됨.
  const { sendScore, sendEnd, gameLoadAt, liveRanking } = props;

  const handleFinish = (result: PlumBlossomSlashResult) => {
    sendEnd({ score: result.score });
    props.onFinish?.(result);
  };

  const { snapshot, handleSlash, activePlatformMotionRef, discipleMotionRef } =
    usePlumBlossomSlashGame({
      ...props,
      playerName,
      liveRanking: liveRanking ?? null,
      gameLoadAt,
      onFinish: handleFinish,
      renderTickRef,
    });

  useEffect(() => {
    if (snapshot.status !== "playing" && snapshot.status !== "gameOver") {
      return;
    }
    sendScore({
      score: snapshot.bestScore,
      floor: snapshot.bestFloor,
      lastSuccessAt: snapshot.bestLastSuccessAt,
    });
  }, [
    sendScore,
    snapshot.status,
    snapshot.bestScore,
    snapshot.bestFloor,
    snapshot.bestLastSuccessAt,
  ]);

  return (
    <section className="mx-auto w-full max-w-[1280px]">
      <div className="relative mx-auto aspect-video w-full max-h-full overflow-hidden rounded-[24px] border border-white/15 bg-[linear-gradient(180deg,rgba(255,252,255,0.12),rgba(255,255,255,0.02)),rgba(23,14,23,0.72)] shadow-[0_28px_90px_rgba(8,6,12,0.42)] backdrop-blur-[18px] sm:rounded-[30px] lg:rounded-[36px]">
        <PlumBlossomSlashScene
          snapshot={snapshot}
          onSlash={handleSlash}
          activePlatformMotionRef={activePlatformMotionRef}
          discipleMotionRef={discipleMotionRef}
          renderTickRef={renderTickRef}
        />

        <header className="pointer-events-none absolute inset-x-0 top-0 z-40 flex items-start justify-between gap-4 py-4 pl-1 pr-4 sm:py-6 sm:pl-2 sm:pr-6 lg:py-8 lg:pl-3 lg:pr-8">
          <div className="text-center py-3">
            <div className="relative inline-block">
              <span
                aria-hidden
                className="pointer-events-none absolute -inset-3 rounded-full blur-md"
                style={{
                  background:
                    "radial-gradient(ellipse at center, rgba(255,240,247,0.78) 0%, rgba(255,200,228,0.42) 42%, transparent 75%)",
                }}
              />
              <img
                src={PLUM_BLOSSOM_ASSETS.logo}
                alt="매화일섬 로고"
                className="relative h-[clamp(3rem,5.5cqw,4.75rem)] w-auto object-contain"
                draggable={false}
              />
            </div>
            <p className="text-sm font-semibold leading-5 text-[#ffe4ef] sm:text-base sm:leading-6 lg:text-lg lg:leading-7 [text-shadow:0_2px_8px_rgba(23,10,20,0.85),0_0_3px_rgba(0,0,0,0.6)]">
              이십사수매화검법을 수련하세요
            </p>
          </div>

          <div className="pointer-events-auto shrink-0">
            <PlumBlossomSlashInfo snapshot={snapshot} />
          </div>
        </header>

        <PlumBlossomSlashRanking snapshot={snapshot} />
        <PlumBlossomSlashHud snapshot={snapshot} />
        <PlumBlossomSlashOverlays snapshot={snapshot} />
      </div>
    </section>
  );
}
