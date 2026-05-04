import { MIRROR_TYPING_ASSETS } from "../../assets";

const batGifUrl = MIRROR_TYPING_ASSETS.bat;

type RoundClearOverlayProps = {
  nextRound: number;
  onContinue: () => void;
};

export function RoundClearOverlay({ nextRound, onContinue }: RoundClearOverlayProps) {
  return (
    <section className="mx-auto mt-10 w-full max-w-3xl rounded-2xl border border-cyan-100/25 bg-slate-950/80 p-7 shadow-2xl backdrop-blur-sm">
      <div className="flex flex-col gap-6 md:flex-row md:items-center">
        <div className="mx-auto shrink-0 rounded-2xl border border-cyan-200/25 bg-black/25 p-3">
          <img src={batGifUrl} alt="npc bat" className="h-28 w-28 object-contain" />
        </div>
        <div className="flex-1">
          <p className="text-xs font-black tracking-[0.2em] text-cyan-100/80">ROUND BRIEFING</p>
          <h2 className="mt-2 text-3xl font-black text-cyan-100">{nextRound}라운드 안내</h2>
          <p className="mt-3 text-sm leading-6 text-slate-100/90">
            박쥐 안내자: 2라운드는 하단이 원본이다. 상단에 상이 비치면 정순,
            <br />
            상단이 비어 있으면 역순으로 입력해.
          </p>
        </div>
      </div>

      <div className="mt-6 text-center">
        <button
          type="button"
          onClick={onContinue}
          className="rounded-xl bg-gradient-to-r from-cyan-300 to-sky-300 px-8 py-3 text-base font-black text-sky-950 shadow-lg transition hover:brightness-105"
        >
          {nextRound}라운드 시작
        </button>
      </div>
    </section>
  );
}
