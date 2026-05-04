import { useLocation, useNavigate } from "react-router-dom";
import { motion } from "framer-motion";
import SpaceBackground from "../components/SpaceBackground";
import { useRoomStore } from "../store/roomStore";
import { useUserStore } from "../store/userStore";
import type { EndRoomPayload, RankEntry } from "../types/game";

const MEDAL: Record<number, string> = { 1: "🥇", 2: "🥈", 3: "🥉" };

export default function ResultPage() {
  const location = useLocation();
  const navigate = useNavigate();
  const { clear: clearRoom } = useRoomStore();
  const nickname = useUserStore((s) => s.nickname);

  const result = location.state as EndRoomPayload | null;

  const handleExit = () => {
    clearRoom();
    navigate("/rooms");
  };

  if (!result) {
    return (
      <div className="relative flex items-center justify-center min-h-screen text-white">
        <SpaceBackground />
        <div className="relative z-10 flex flex-col items-center gap-4">
          <p className="text-white/50">결과 데이터가 없습니다.</p>
          <button
            onClick={handleExit}
            className="px-6 py-3 rounded-xl bg-purple-600 hover:bg-purple-500 font-bold transition"
          >
            방 목록으로
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="relative flex flex-col min-h-screen text-white">
      <SpaceBackground />

      <main className="relative z-10 flex-1 flex flex-col items-center justify-center px-8 py-12 gap-8">
        {/* 차원 종료 카드 */}
        <motion.div
          initial={{ opacity: 0, y: 30 }}
          animate={{ opacity: 1, y: 0 }}
          className="relative w-full max-w-2xl rounded-[28px] bg-white/3 border border-white/10 backdrop-blur-2xl p-12 flex flex-col gap-8 shadow-[0_8px_60px_rgba(168,85,247,0.12)] overflow-hidden"
        >
          {/* 위쪽 미세한 빛줄 */}
          <span className="pointer-events-none absolute inset-x-12 top-0 h-px bg-linear-to-r from-transparent via-purple-300/40 to-transparent" />

          {/* 상단 라벨 + 방 제목 */}
          <div className="flex items-center justify-between gap-4 flex-wrap">
            <div className="flex items-center gap-2.5">
              <motion.span
                className="w-1.5 h-1.5 rounded-full bg-cyan-300 shrink-0"
                animate={{ opacity: [1, 0.3, 1] }}
                transition={{ duration: 1.6, repeat: Infinity }}
              />
              <p className="text-purple-200/70 text-[0.7rem] tracking-[0.4em] font-medium uppercase">
                귀환 대기중
              </p>
            </div>
            <p className="text-white/85 text-sm tracking-wide font-medium">
              {result.title}
            </p>
          </div>

          {/* 내 최종 결과 */}
          <motion.div
            initial={{ opacity: 0, scale: 0.92 }}
            animate={{ opacity: 1, scale: 1 }}
            transition={{ delay: 0.15 }}
            className="flex flex-col items-center gap-2"
          >
            <span className="text-purple-200/50 text-[0.9rem] tracking-[0.35em] uppercase">
              최종 결과
            </span>
            {result.rank <= 3 && (
              <p className="text-6xl leading-none drop-shadow-[0_2px_18px_rgba(168,85,247,0.4)]">
                {MEDAL[result.rank]}
              </p>
            )}
            <div className="mt-1 flex items-baseline gap-2">
              <span className="text-6xl font-extralight text-white tabular-nums [text-shadow:0_2px_24px_rgba(168,85,247,0.45)]">
                {result.rank}
              </span>
              <span className="text-6xl font-extralight text-purple-200/70">
                위
              </span>
            </div>
            <span className="mt-1 text-base text-purple-200/80 tabular-nums tracking-wider">
              {result.score.toLocaleString()}
              <span className="ml-1 text-purple-300/50">점</span>
            </span>
          </motion.div>

          {/* 구분선 */}
          <div className="h-px bg-linear-to-r from-transparent via-white/15 to-transparent" />

          {/* 순위표 */}
          <motion.div
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: 0.3 }}
            className="flex flex-col gap-1.5"
          >
            {result.participants.map((e: RankEntry, i: number) => {
              const isMe = e.nickname === nickname;
              const isTop3 = e.rank <= 3;
              return (
                <motion.div
                  key={e.nickname}
                  initial={{ opacity: 0, x: -20 }}
                  animate={{ opacity: 1, x: 0 }}
                  transition={{ delay: 0.4 + i * 0.04 }}
                  className={[
                    "grid grid-cols-[44px_minmax(0,1fr)_auto] items-center gap-3 rounded-xl border px-4 py-2.5 transition",
                    isMe
                      ? "border-white/30 bg-white/8 shadow-[0_0_20px_rgba(216,180,254,0.18)]"
                      : isTop3
                        ? "border-white/15 bg-white/3"
                        : "border-white/8 bg-transparent",
                  ].join(" ")}
                >
                  <span
                    className={[
                      "text-center text-base font-bold tabular-nums",
                      isTop3 ? "text-purple-100" : "text-purple-200/50",
                    ].join(" ")}
                  >
                    {MEDAL[e.rank] ?? `#${e.rank}`}
                  </span>
                  <span
                    className={[
                      "min-w-0 truncate text-base tracking-wide",
                      isMe ? "text-white font-semibold" : "text-purple-100/80",
                    ].join(" ")}
                    title={e.nickname}
                  >
                    {e.nickname}
                  </span>
                  <span
                    className={[
                      "text-base tabular-nums",
                      isMe ? "text-white font-semibold" : "text-purple-200/70",
                    ].join(" ")}
                  >
                    {e.score.toLocaleString()}
                  </span>
                </motion.div>
              );
            })}
          </motion.div>
        </motion.div>

        {/* 나가기 */}
        <motion.button
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          transition={{ delay: 0.7 }}
          onClick={handleExit}
          className="group px-10 py-3 rounded-xl bg-purple-600/35 hover:bg-purple-500/55 border border-purple-300/50 hover:border-cyan-200/80 hover:shadow-[0_0_24px_rgba(168,85,247,0.45)] text-white font-semibold tracking-[0.25em] transition backdrop-blur-sm"
        >
          <span className="text-cyan-200/90 group-hover:text-cyan-100 transition">
            ◂
          </span>{" "}
          정거장으로 귀환
        </motion.button>
      </main>
    </div>
  );
}

