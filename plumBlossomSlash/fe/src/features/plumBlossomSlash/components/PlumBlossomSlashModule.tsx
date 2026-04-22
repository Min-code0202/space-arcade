import {
  PlumBlossomSlashHud,
  PlumBlossomSlashInfo,
  PlumBlossomSlashOverlays,
  PlumBlossomSlashRanking,
} from "./PlumBlossomSlashPanels";
import { PlumBlossomSlashScene } from "./PlumBlossomSlashScene";
import { usePlumBlossomSlashGame } from "../hooks/usePlumBlossomSlashGame";
import type { PlumBlossomSlashModuleProps } from "../types";

export function PlumBlossomSlashModule(props: PlumBlossomSlashModuleProps) {
  const { snapshot, handleSlash, restart, activePlatformMotionRef } =
    usePlumBlossomSlashGame(props);

  return (
    <section className="mx-auto w-full max-w-[1600px]">
      <div className="relative aspect-video w-full overflow-hidden rounded-[24px] border border-white/15 bg-[linear-gradient(180deg,rgba(255,252,255,0.12),rgba(255,255,255,0.02)),rgba(23,14,23,0.72)] shadow-[0_28px_90px_rgba(8,6,12,0.42)] backdrop-blur-[18px] sm:rounded-[30px] lg:rounded-[36px]">
        <PlumBlossomSlashScene
          snapshot={snapshot}
          onSlash={handleSlash}
          activePlatformMotionRef={activePlatformMotionRef}
        />

        <header className="pointer-events-none absolute inset-x-0 top-0 z-30 flex items-start justify-between gap-4 p-4 sm:p-6 lg:p-8">
          <div className="max-w-[min(42vw,560px)] rounded-[22px] border border-white/10 bg-[linear-gradient(180deg,rgba(19,10,19,0.58),rgba(19,10,19,0.28))] px-4 py-3 shadow-[0_18px_36px_rgba(10,6,12,0.24)] backdrop-blur-[10px] sm:px-5">
            <h1 className="text-[clamp(2rem,3.4vw,3.8rem)] font-semibold tracking-[-0.04em] text-rose-50">
              매화일섬
            </h1>
            <p className="mt-1 text-[0.82rem] leading-5 text-rose-50/76 sm:text-sm sm:leading-6">
              클릭 타이밍으로 대나무를 이어 올려 이십사수매화검법의 경지를
              높이십시오
            </p>
          </div>

          <div className="pointer-events-auto shrink-0">
            <PlumBlossomSlashInfo snapshot={snapshot} />
          </div>
        </header>

        <PlumBlossomSlashRanking snapshot={snapshot} />
        <PlumBlossomSlashHud snapshot={snapshot} />
        <PlumBlossomSlashOverlays snapshot={snapshot} onRestart={restart} />
      </div>
    </section>
  );
}
