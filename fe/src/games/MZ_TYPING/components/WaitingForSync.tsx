import { motion } from "framer-motion";

/** 동시 시작 전 — 공통 WaitingForOthers와 동일 역할, MZ_TYPING 폴더 내 자립. */
export function WaitingForSync() {
  return (
    <div className="absolute inset-0 z-20 flex flex-col items-center justify-center gap-8 bg-black/50 backdrop-blur-sm pointer-events-none">
      <div className="relative w-28 h-28 mz-typing-dj-vinyl-wrap" aria-hidden>
        <motion.div
          className="absolute inset-0 rounded-full border-2 border-transparent mz-typing-dj-vinyl-ring"
          animate={{ rotate: 360 }}
          transition={{ duration: 2.2, repeat: Infinity, ease: "linear" }}
        />
        <motion.div
          className="absolute inset-4 rounded-full border-2 border-transparent"
          style={{
            borderTopColor: "rgba(103,232,249,0.75)",
            borderLeftColor: "rgba(103,232,249,0.35)",
          }}
          animate={{ rotate: -360 }}
          transition={{ duration: 1.6, repeat: Infinity, ease: "linear" }}
        />
        <div className="absolute inset-0 flex items-center justify-center">
          <span className="text-[10px] font-black tracking-[0.25em] text-fuchsia-300/90">
            SYNC
          </span>
        </div>
      </div>

      <div className="flex flex-col items-center gap-2 text-center px-6">
        <span className="mz-typing-on-air-badge">ON AIR · WAIT</span>
        <p className="text-xl font-light text-white tracking-wide [text-shadow:0_0_20px_rgba(168,85,247,0.5)]">
          크루 동기화 중 — 비트 시작 직전
          <motion.span
            className="inline-block ml-1"
            animate={{ opacity: [0.2, 1, 0.2] }}
            transition={{ duration: 1.2, repeat: Infinity, ease: "easeInOut" }}
          >
            ...
          </motion.span>
        </p>
        <p className="text-sm text-muted-foreground max-w-xs leading-relaxed">
          모든 DJ가 같은 타임라인에 올라오면 라운드가 열립니다.
        </p>
      </div>
    </div>
  );
}
