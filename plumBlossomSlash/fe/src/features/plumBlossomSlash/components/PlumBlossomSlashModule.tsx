import {
  PlumBlossomSlashHud,
  PlumBlossomSlashInfo,
  PlumBlossomSlashOverlays,
  PlumBlossomSlashRanking,
} from "./PlumBlossomSlashPanels";
import { PLUM_BLOSSOM_ASSETS } from "../assets";
import { PlumBlossomSlashScene } from "./PlumBlossomSlashScene";
import { usePlumBlossomSlashGame } from "../hooks/usePlumBlossomSlashGame";
import type { PlumBlossomSlashModuleProps } from "../types";

export function PlumBlossomSlashModule(props: PlumBlossomSlashModuleProps) {
  const { snapshot, handleSlash, activePlatformMotionRef, discipleMotionRef } =
    usePlumBlossomSlashGame(props);

  return (
    <section className="mx-auto w-full max-w-[1600px]">
      <div className="relative aspect-video w-full overflow-hidden rounded-[24px] border border-white/15 bg-[linear-gradient(180deg,rgba(255,252,255,0.12),rgba(255,255,255,0.02)),rgba(23,14,23,0.72)] shadow-[0_28px_90px_rgba(8,6,12,0.42)] backdrop-blur-[18px] sm:rounded-[30px] lg:rounded-[36px]">
        <PlumBlossomSlashScene
          snapshot={snapshot}
          onSlash={handleSlash}
          activePlatformMotionRef={activePlatformMotionRef}
          discipleMotionRef={discipleMotionRef}
        />

        <header className="pointer-events-none absolute inset-x-0 top-0 z-30 flex items-start justify-between gap-4 p-4 sm:p-6 lg:p-8">
          <div className="rounded-[22px] text-center border border-white/10 px-4 py-3 backdrop-blur-[10px] sm:px-5">
            <img
              src={PLUM_BLOSSOM_ASSETS.logo}
              alt="매화일섬 로고"
              className="h-[clamp(4rem,7vw,6rem)] w-auto object-contain"
              draggable={false}
            />
            <p className="mt-2 text-[0.82rem] leading-5 text-rose-50/76 sm:text-sm sm:leading-6">
              이십사수매화검법으로 목재 발판을 쌓아 올리세요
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
