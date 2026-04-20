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
  const isImportant = line.length >= 14 || line.includes("!") || line.includes("?");
  return (
    <aside className={`flex flex-col gap-2 ${side === "left" ? "items-start" : "items-end"} ${floatingClassName ?? ""}`}>
      <div
        className={`${isImportant ? "w-[230px]" : "w-[210px]"} rounded-2xl border border-cyan-100/45 bg-[#07233b]/72 p-3 backdrop-blur-[2px] transition-all duration-300 ${
          active
            ? "scale-[1.03] shadow-[0_0_26px_rgba(72,213,255,0.34)]"
            : "scale-100 shadow-[0_0_12px_rgba(72,213,255,0.16)]"
        }`}
      >
        <div className="mb-2 text-sm font-extrabold tracking-wide text-cyan-100">{name}</div>
        <div className={`${isImportant ? "min-h-[72px] text-[16px]" : "min-h-[54px] text-[14px]"} font-semibold leading-snug text-sky-50`}>{line}</div>
      </div>
      <div className={`mt-1 flex w-full overflow-visible ${side === "left" ? "justify-start" : "justify-end"}`}>
        <img
          src={imgSrc}
          alt={`${name} NPC`}
          className={`h-[264px] w-auto object-contain drop-shadow-[0_20px_35px_rgba(0,0,0,0.45)] transition-all duration-300 ${
            active ? "scale-[1.4] opacity-100 translate-y-0" : "scale-[1.34] opacity-86 translate-y-1"
          } ${side === "left" ? "origin-bottom-left" : "origin-bottom-right"}`}
        />
      </div>
    </aside>
  );
}
