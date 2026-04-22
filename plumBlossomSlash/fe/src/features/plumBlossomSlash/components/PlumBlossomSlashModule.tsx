import { PlumBlossomSlashHud, PlumBlossomSlashInfo, PlumBlossomSlashOverlays, PlumBlossomSlashRanking } from "./PlumBlossomSlashPanels";
import { PlumBlossomSlashScene } from "./PlumBlossomSlashScene";
import { usePlumBlossomSlashGame } from "../hooks/usePlumBlossomSlashGame";
import type { PlumBlossomSlashModuleProps } from "../types";

export function PlumBlossomSlashModule(props: PlumBlossomSlashModuleProps) {
  const { snapshot, handleSlash, restart } = usePlumBlossomSlashGame(props);

  return (
    <section className="mx-auto w-full max-w-[1480px] rounded-[24px] border border-white/15 bg-[linear-gradient(180deg,rgba(255,252,255,0.12),rgba(255,255,255,0.02)),rgba(23,14,23,0.72)] p-4 shadow-[0_28px_90px_rgba(8,6,12,0.42)] backdrop-blur-[18px] sm:rounded-[30px] sm:p-6 lg:rounded-[36px] lg:p-7">
      <header className="mb-6 flex flex-col gap-5 lg:flex-row lg:items-start lg:justify-between">
        <div>
          <span className="inline-flex items-center gap-2 text-[0.78rem] font-bold uppercase tracking-[0.18em] text-rose-200 before:h-px before:w-8 before:bg-current before:opacity-60 before:content-['']">
            화산파 수련 모듈
          </span>
          <h1 className="mt-2 text-[clamp(2.2rem,3.6vw,4rem)] font-semibold tracking-[-0.04em] text-rose-50">
            매화일섬
          </h1>
          <p className="max-w-[680px] text-sm leading-6 text-rose-50/78 sm:text-base">
            클릭 타이밍으로 대나무를 이어 올려 이십사수매화검법의 경지를 높이십시오.
          </p>
        </div>
        <PlumBlossomSlashInfo snapshot={snapshot} />
      </header>

      <div className="relative grid gap-4 max-[920px]:gap-3">
        <PlumBlossomSlashRanking snapshot={snapshot} />
        <PlumBlossomSlashHud snapshot={snapshot} />
        <PlumBlossomSlashScene snapshot={snapshot} onSlash={handleSlash} />
        <PlumBlossomSlashOverlays snapshot={snapshot} onRestart={restart} />
      </div>
    </section>
  );
}
