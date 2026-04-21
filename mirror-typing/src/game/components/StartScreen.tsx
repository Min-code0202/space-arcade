type StartScreenProps = {
  onStart: () => void;
};

export function StartScreen({ onStart }: StartScreenProps) {
  return (
    <section className="mx-auto w-full max-w-3xl rounded-2xl border border-violet-100/20 bg-slate-950/72 p-7 shadow-2xl backdrop-blur-sm">
      <div className="flex flex-col gap-6 md:flex-row md:items-center">
        <div className="mx-auto shrink-0 rounded-2xl border border-violet-200/20 bg-black/25 p-3">
          <img src="/img/bat.gif" alt="npc bat" className="h-28 w-28 object-contain" />
        </div>
        <div className="flex-1">
          <p className="text-xs font-black tracking-[0.2em] text-violet-200/80">NPC BRIEFING</p>
          <h1 className="mt-1 text-4xl font-black tracking-tight text-violet-100">Mirror Typing</h1>
          <p className="mt-3 text-sm leading-6 text-violet-100/90">
            박쥐 안내자: 1라운드는 상단 원본을 보고 하단에 반사가 있는지 확인해.
            <br />
            반사가 있으면 정순, 없으면 역순으로 입력하면 된다.
          </p>
        </div>
      </div>

      <div className="mt-5 rounded-xl border border-violet-200/20 bg-black/30 p-4 text-left text-sm text-violet-100/90">
        <p>1. Round 1: 상단 원본 고정, 하단 반사 유무로 정순/역순 결정</p>
        <p>2. Round 2: 하단 원본 고정, 상단 반사 유무로 정순/역순 결정</p>
        <p>3. 점수: 정답 +1, 오답 0</p>
      </div>

      <div className="mt-6 text-center">
        <button
          type="button"
          onClick={onStart}
          className="rounded-xl bg-gradient-to-r from-violet-300 to-fuchsia-300 px-8 py-3 text-base font-black text-violet-950 shadow-lg transition hover:brightness-105"
        >
          Round 1 시작
        </button>
      </div>
    </section>
  );
}
