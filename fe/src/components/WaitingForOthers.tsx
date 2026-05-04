import { motion } from "framer-motion";
import "./WaitingForOthers.css";

/**
 * 미니게임 모듈이 mount된 후 scheduledStartAt까지 대기하는 동안 표시하는 공용 화면.
 * 모든 클라이언트가 동일 wall-clock에 게임 시퀀스를 시작하기 위한 sync 윈도우 UI.
 */
export default function WaitingForOthers() {
  return (
    <div className="waiting-for-others-root absolute inset-0 flex flex-col items-center justify-center gap-8 bg-black/40 backdrop-blur-sm pointer-events-none">
      {/* 회전 링 */}
      <div className="relative w-24 h-24">
        <motion.div
          className="absolute inset-0 rounded-full border-2 border-transparent"
          style={{
            borderTopColor: "rgba(168,85,247,0.85)",
            borderRightColor: "rgba(168,85,247,0.4)",
            filter: "drop-shadow(0 0 12px rgba(168,85,247,0.6))",
          }}
          animate={{ rotate: 360 }}
          transition={{ duration: 2, repeat: Infinity, ease: "linear" }}
        />
        <motion.div
          className="absolute inset-3 rounded-full border-2 border-transparent"
          style={{
            borderTopColor: "rgba(103,232,249,0.85)",
            borderLeftColor: "rgba(103,232,249,0.4)",
            filter: "drop-shadow(0 0 10px rgba(103,232,249,0.55))",
          }}
          animate={{ rotate: -360 }}
          transition={{ duration: 1.4, repeat: Infinity, ease: "linear" }}
        />
        <motion.div
          className="absolute inset-8 rounded-full"
          style={{
            background:
              "radial-gradient(circle, rgba(216,180,254,0.9) 0%, rgba(168,85,247,0.45) 55%, transparent 80%)",
            filter: "blur(2px)",
          }}
          animate={{ scale: [1, 1.25, 1], opacity: [0.7, 1, 0.7] }}
          transition={{ duration: 1.8, repeat: Infinity, ease: "easeInOut" }}
        />
      </div>

      <div className="flex flex-col items-center gap-2">
        <p className="text-cyan-200/80 text-[0.7rem] tracking-[0.4em] font-medium uppercase">
          ▸ WAIT
        </p>
        <p className="text-2xl font-extralight text-white tracking-wider [text-shadow:0_0_18px_rgba(168,85,247,0.45)]">
          다른 참가자 기다리는 중
          <motion.span
            className="inline-block ml-1"
            animate={{ opacity: [0.2, 1, 0.2] }}
            transition={{ duration: 1.2, repeat: Infinity, ease: "easeInOut" }}
          >
            ...
          </motion.span>
        </p>
      </div>
    </div>
  );
}
