import { motion, AnimatePresence } from "framer-motion";
import { useEffect } from "react";

interface WaitingRoomGuideModalProps {
  open: boolean;
  onClose: () => void;
}

/**
 * 대기방에서 호스트가 인원 모집하는 동안 보여주는 서비스 컨셉 안내 모달.
 * 랜덤 차원이동 → 차원별 미니게임 → 누적 순위 컨셉을 짧게 설명.
 */
export default function WaitingRoomGuideModal({
  open,
  onClose,
}: WaitingRoomGuideModalProps) {
  // ESC 닫기
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, onClose]);

  return (
    <AnimatePresence>
      {open && (
        <motion.div
          className="fixed inset-0 z-[60] flex items-center justify-center px-4"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.2 }}
        >
          {/* 배경 dim — 클릭 시 닫힘 */}
          <button
            type="button"
            aria-label="닫기"
            onClick={onClose}
            className="absolute inset-0 bg-black/70 backdrop-blur-sm cursor-default"
          />

          <motion.div
            initial={{ opacity: 0, scale: 0.95, y: 20 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.95, y: 20 }}
            transition={{ duration: 0.25, ease: [0.16, 1, 0.3, 1] }}
            className="relative w-full max-w-xl rounded-3xl border border-purple-300/30 bg-linear-to-br from-indigo-950/85 via-purple-950/85 to-slate-950/85 p-9 backdrop-blur-2xl shadow-[0_0_60px_rgba(168,85,247,0.3)]"
          >
            {/* 상단 빛줄 */}
            <span className="pointer-events-none absolute inset-x-12 top-0 h-px bg-linear-to-r from-transparent via-purple-300/60 to-transparent" />

            {/* 닫기 버튼 (오른쪽 위) */}
            <button
              type="button"
              onClick={onClose}
              className="absolute top-5 right-5 w-8 h-8 rounded-full flex items-center justify-center text-purple-200/60 hover:text-white hover:bg-white/10 transition"
              aria-label="닫기"
            >
              ✕
            </button>

            {/* 헤더 */}
            <div className="flex flex-col items-center gap-2 mb-6">
              <p className="text-cyan-300/80 text-[0.7rem] tracking-[0.5em] font-semibold uppercase">
                ⟢ 서비스 소개 ⟣
              </p>
              <h2 className="text-3xl font-bold text-white tracking-[0.2em] [text-shadow:0_0_18px_rgba(168,85,247,0.6)]">
                우주오락실
              </h2>
              <div className="h-px w-32 bg-linear-to-r from-transparent via-purple-300/50 to-transparent" />
            </div>

            {/* 컨셉 설명 */}
            <ol className="flex flex-col gap-4 text-purple-100/90 text-[0.95rem] leading-relaxed">
              <li className="flex gap-3">
                <span className="flex-shrink-0 w-7 h-7 rounded-full bg-purple-500/30 border border-purple-300/50 flex items-center justify-center text-purple-100 font-bold text-sm">
                  1
                </span>
                <p>
                  <strong className="text-cyan-200">차원이동</strong>으로 매
                  라운드
                  <strong className="text-cyan-200"> 랜덤 게임</strong>이
                  선택됩니다. <br /> 다음 게임은 뭘까요?
                </p>
              </li>
              <li className="flex gap-3">
                <span className="flex-shrink-0 w-7 h-7 rounded-full bg-purple-500/30 border border-purple-300/50 flex items-center justify-center text-purple-100 font-bold text-sm">
                  2
                </span>
                <p>
                  착지한 차원에 맞는{" "}
                  <strong className="text-cyan-200">미니게임</strong>을 함께
                  플레이합니다.
                </p>
              </li>
              <li className="flex gap-3">
                <span className="flex-shrink-0 w-7 h-7 rounded-full bg-purple-500/30 border border-purple-300/50 flex items-center justify-center text-purple-100 font-bold text-sm">
                  3
                </span>
                <p>
                  매 게임 순위 →{" "}
                  <strong className="text-cyan-200">누적 점수</strong>로
                  환산됩니다.
                  <br /> 모든 차원이 끝난 후 누적 1위가{" "}
                  <strong className="text-amber-300">차원 챔피언</strong>!
                </p>
              </li>
            </ol>

            {/* 하단 — 시작 버튼 */}
            <div className="mt-7 flex justify-center">
              <button
                type="button"
                onClick={onClose}
                className="px-8 py-2.5 rounded-xl bg-purple-600/40 hover:bg-purple-500/55 border border-purple-300/50 hover:border-cyan-200/80 hover:shadow-[0_0_22px_rgba(168,85,247,0.45)] text-white font-semibold tracking-[0.25em] text-sm transition"
              >
                알겠어요 ◂
              </button>
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
