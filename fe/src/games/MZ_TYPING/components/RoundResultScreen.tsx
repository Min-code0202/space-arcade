import { motion } from "framer-motion";
import type { TypingEndEntry, TypingResultPayload } from "../socket/types";

interface RoundResultScreenProps {
  nickname: string;
  personalResult: TypingResultPayload | null;
  leaderboard: TypingEndEntry[];
  roundNumber: number;
  totalRounds: number;
  sentenceLength: number;
}

function calcTypingSpeed(sentenceLength: number, elapsedMs: number, accuracy: number): number {
  if (elapsedMs <= 0 || sentenceLength <= 0) return 0;
  const correctChars = Math.round(sentenceLength * accuracy / 100);
  return Math.round((correctChars * 60000) / elapsedMs);
}

function rowStyle(isMe: boolean) {
  if (isMe) {
    return {
      bg: "bg-primary/10",
      border: "border border-primary/50",
      rankColor: "text-primary",
      nameColor: "text-primary font-bold",
      speedColor: "text-primary",
    };
  }
  return {
    bg: "bg-card",
    border: "border border-border",
    rankColor: "text-muted-foreground",
    nameColor: "text-foreground",
    speedColor: "text-muted-foreground",
  };
}

export function RoundResultScreen({
  nickname,
  personalResult: _personalResult,
  leaderboard,
  roundNumber,
  totalRounds,
  sentenceLength,
}: RoundResultScreenProps) {
  return (
    <motion.div
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      className="flex flex-col items-center h-full w-full max-w-2xl mx-auto px-8 pt-12 pb-12 gap-5 overflow-y-auto"
    >
      <div className="w-full flex flex-col items-center gap-2 mb-2">
        <p className="text-2xl font-black text-primary">
          라운드 {roundNumber} / {totalRounds}
        </p>
      </div>

      <div className="w-full flex flex-col gap-3">
        {leaderboard.map((entry, idx) => {
          const isMe = entry.nickname === nickname;
          const speed = calcTypingSpeed(sentenceLength, entry.elapsedMs, entry.accuracy);
          const s = rowStyle(isMe);

          return (
            <motion.div
              key={entry.nickname}
              initial={{ x: -16, opacity: 0 }}
              animate={{ x: 0, opacity: 1 }}
              transition={{ delay: 0.08 + idx * 0.06 }}
              className={`flex items-center px-7 py-5 rounded-2xl ${s.bg} ${s.border} gap-5`}
            >
              <span className={`w-14 text-lg font-black tabular-nums shrink-0 ${s.rankColor}`}>
                {entry.rank}위
              </span>
              <span className={`flex-1 text-lg font-semibold truncate ${s.nameColor}`}>
                {isMe ? "나 (YOU)" : entry.nickname}
              </span>
              <span className={`text-lg font-mono tabular-nums shrink-0 ${s.speedColor}`}>
                {speed}타
              </span>
            </motion.div>
          );
        })}
      </div>

      <p className="mt-4 text-muted-foreground text-sm animate-pulse">
        잠시 후 다음 라운드가 시작됩니다...
      </p>
    </motion.div>
  );
}
