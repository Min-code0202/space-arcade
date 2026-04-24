import type { NpcSpeaker } from "../types";

type NpcPanelProps = {
  side: NpcSpeaker;
  active: boolean;
  name: string;
  line: string;
  imgSrc: string;
  floatingClassName?: string;
};

export function NpcPanel({ side, active, name, line, imgSrc, floatingClassName }: NpcPanelProps) {
  return (
    <aside className={`pointer-events-none flex flex-col items-center ${side === "left" ? "md:items-start" : "md:items-end"} ${floatingClassName ?? ""}`}>
      <div className={`relative flex flex-col items-center ${active ? "npc-react" : ""}`}>
        <div
          className={`relative z-[30] mb-2 w-max max-w-[240px] rounded-xl border border-cyan-100/45 bg-[#071c2d]/90 px-3 py-2 text-[12px] font-semibold leading-snug text-sky-50 shadow-[0_0_14px_rgba(72,213,255,0.24)] transition-all duration-200 ${
            active ? "scale-[1.02] opacity-100" : "scale-100 opacity-90"
          }`}
        >
          <div className="mb-0.5 text-[10px] font-black tracking-[0.08em] text-cyan-100/80">{name}</div>
          <div className="whitespace-normal break-words">{line}</div>
          <span
            className="absolute -bottom-1 left-1/2 h-2 w-2 -translate-x-1/2 rotate-45 border-b border-r border-cyan-100/45 bg-[#071c2d]/90"
          />
        </div>

        <img
          src={imgSrc}
          alt={`${name} NPC`}
          className={`relative z-[20] h-[220px] w-auto origin-center object-contain drop-shadow-[0_16px_26px_rgba(0,0,0,0.42)] transition-all duration-250 ${
            active ? "scale-[2.0] opacity-100 translate-y-0" : "scale-[1.86] opacity-85 translate-y-0.5"
          }`}
        />
      </div>
    </aside>
  );
}
