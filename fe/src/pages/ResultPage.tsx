import { useLocation, useNavigate } from "react-router-dom";
import { motion } from "framer-motion";
import SpaceBackground from "../components/SpaceBackground";
import { useRoomStore } from "../store/roomStore";
import { useUserStore } from "../store/userStore";
import type { EndRoomPayload, RankEntry } from "../types/game";
import "./ResultPage.css";

const MEDAL: Record<number, string> = { 1: "🥇", 2: "🥈", 3: "🥉" };

const PODIUM_META: Record<
  number,
  { color: string; glow: string; heightRem: number }
> = {
  1: {
    color: "#ffd76a",
    glow: "rgba(255, 215, 106, 0.55)",
    heightRem: 11,
  },
  2: {
    color: "#dde7f5",
    glow: "rgba(221, 231, 245, 0.45)",
    heightRem: 8.5,
  },
  3: {
    color: "#e3a576",
    glow: "rgba(227, 165, 118, 0.4)",
    heightRem: 6.5,
  },
};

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

  const sorted = [...result.participants].sort((a, b) => a.rank - b.rank);
  const top3 = sorted.filter((e) => e.rank <= 3);
  const rest = sorted.filter((e) => e.rank > 3);
  const top3ByRank = new Map<number, RankEntry[]>();
  for (const e of top3) {
    const arr = top3ByRank.get(e.rank);
    if (arr) arr.push(e);
    else top3ByRank.set(e.rank, [e]);
  }

  return (
    <div className="result-page relative flex flex-col min-h-screen text-white overflow-hidden">
      <SpaceBackground />
      <div className="result-grand-halo" aria-hidden />
      <div className="result-twinkles" aria-hidden>
        {Array.from({ length: 16 }).map((_, i) => (
          <span
            key={i}
            className="result-twinkle"
            style={{
              left: `${(i * 73) % 100}%`,
              top: `${(i * 41 + 7) % 95}%`,
              animationDelay: `${(i * 0.27) % 3}s`,
            }}
          />
        ))}
      </div>

      <main className="relative z-10 flex-1 flex flex-col items-center justify-center px-8 py-12 gap-10">
        <motion.div
          initial={{ opacity: 0, y: -20, scale: 0.95 }}
          animate={{ opacity: 1, y: 0, scale: 1 }}
          transition={{ duration: 0.7, ease: [0.16, 1, 0.3, 1] }}
          className="flex flex-col items-center gap-2"
        >
          <h1 className="result-title">차원 종료</h1>
          <p className="text-purple-200/60 text-lg tracking-[0.3em] uppercase mt-1">
            {result.title}
          </p>
        </motion.div>

        <div className="flex flex-col lg:flex-row items-center lg:items-start justify-center gap-8 w-full max-w-5xl">
          {top3.length > 0 && (
            <div className="flex flex-col gap-3 flex-1 min-w-0 max-w-[600px] w-full">
              {[1, 2, 3].map((rank) => {
                const entries = top3ByRank.get(rank);
                if (!entries || entries.length === 0) return null;
                const meta = PODIUM_META[rank];
                const sharedScore = entries[0].score;
                const isMeInGroup = entries.some(
                  (e) => e.nickname === nickname,
                );
                const enterDelay = rank === 1 ? 0.3 : rank === 2 ? 0.5 : 0.7;
                return (
                  <motion.div
                    key={rank}
                    initial={{ opacity: 0, y: 24 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={{
                      delay: enterDelay,
                      duration: 0.55,
                      ease: [0.16, 1, 0.3, 1],
                    }}
                    className={`result-tier result-tier--rank-${rank} ${isMeInGroup ? "is-me-in-group" : ""}`}
                    style={
                      {
                        "--tier-color": meta.color,
                        "--tier-glow": meta.glow,
                      } as React.CSSProperties
                    }
                  >
                    <div className="result-tier-header">
                      <span className="result-tier-medal">{MEDAL[rank]}</span>
                      <div className="result-tier-meta">
                        <span className="result-tier-score">
                          {sharedScore.toLocaleString()}
                          <span className="result-tier-score-unit">점</span>
                        </span>
                      </div>
                    </div>
                    <div className="result-tier-names">
                      {entries.slice(0, 6).map((e) => {
                        const isMe = e.nickname === nickname;
                        return (
                          <span
                            key={e.nickname}
                            className={`result-tier-name ${isMe ? "is-me" : ""}`}
                            title={e.nickname}
                          >
                            {e.nickname}
                          </span>
                        );
                      })}
                      {entries.length > 6 && (
                        <span className="result-tier-more">
                          외 {entries.length - 6}명
                        </span>
                      )}
                    </div>
                  </motion.div>
                );
              })}
            </div>
          )}

          {rest.length > 0 && (
            <motion.div
              initial={{ opacity: 0, x: 30 }}
              animate={{ opacity: 1, x: 0 }}
              transition={{ delay: 1.2, duration: 0.5 }}
              className="result-rest w-full lg:w-[280px] lg:shrink-0"
            >
              {result.rank > 3 && (
                <div className="result-rest-yours">
                  <span className="result-rest-yours-label">
                    내 순위{" "}
                    <span className="result-rest-yours-rank">
                      {result.rank}
                    </span>
                    위
                  </span>
                  <span className="result-rest-yours-score">
                    {result.score.toLocaleString()}점
                  </span>
                </div>
              )}
              <div className="flex flex-col gap-1.5 overflow-y-auto pr-1">
                {rest.slice(0, 7).map((e) => {
                  const isMe = e.nickname === nickname;
                  return (
                    <div
                      key={e.nickname}
                      className={`result-rest-row ${isMe ? "is-me" : ""}`}
                    >
                      <span className="result-rest-rank">#{e.rank}</span>
                      <span className="result-rest-name" title={e.nickname}>
                        {e.nickname}
                      </span>
                      <span className="result-rest-score">
                        {e.score.toLocaleString()}
                      </span>
                    </div>
                  );
                })}
              </div>
            </motion.div>
          )}
        </div>

        <motion.button
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          transition={{ delay: 1.7 }}
          onClick={handleExit}
          className="group mt-4 px-12 py-3.5 rounded-xl bg-amber-500/20 hover:bg-amber-400/35 border border-amber-300/45 hover:border-amber-200/80 hover:shadow-[0_0_28px_rgba(255,215,106,0.45)] text-amber-50 font-semibold tracking-[0.3em] transition backdrop-blur-sm"
        >
          <span className="text-amber-200/90 group-hover:text-amber-100 transition">
            ◂
          </span>{" "}
          정거장으로 귀환
        </motion.button>
      </main>
    </div>
  );
}
