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

function calcTypingSpeed(
  sentenceLength: number,
  elapsedMs: number,
  accuracy: number,
): number {
  if (elapsedMs <= 0 || sentenceLength <= 0) return 0;
  const correctChars = Math.round((sentenceLength * accuracy) / 100);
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
  personalResult,
  leaderboard,
  roundNumber,
  totalRounds,
  sentenceLength,
}: RoundResultScreenProps) {
  const acc = personalResult?.accuracy ?? 0;
  const isSuccess = acc >= 80;
  const roundScore = personalResult?.score ?? 0;
  const combo = personalResult?.combo ?? 0;

  return (
    <motion.div
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      className="flex flex-col items-center h-full w-full max-w-2xl mx-auto px-8 pt-8 pb-12 gap-6 overflow-y-auto"
    >
      {personalResult && (
        <motion.div
          initial={{ opacity: 0, scale: 0.92 }}
          animate={{ opacity: 1, scale: 1 }}
          className="w-full max-w-md"
        >
          <motion.h2
            initial={{ y: -20, opacity: 0 }}
            animate={{ y: 0, opacity: 1 }}
            className={`text-5xl md:text-6xl font-black text-center mb-6 ${
              isSuccess ? "text-accent" : "text-destructive"
            }`}
          >
            {isSuccess ? "성공!" : "실패..."}
          </motion.h2>

          <div className="bg-card p-8 rounded-2xl border border-border shadow-2xl space-y-6">
            <div className="text-center mb-2">
              <p className="text-muted-foreground mb-1 text-sm">정확도</p>
              <p className="text-5xl font-mono font-bold text-primary">
                {Math.round(acc)}%
              </p>
            </div>

            <div className="space-y-2 text-base border-t border-border pt-4">
              <div className="flex justify-between gap-4">
                <span className="text-muted-foreground">라운드 점수</span>
                <span className="font-mono font-bold text-accent tabular-nums">
                  {roundScore}
                </span>
              </div>
              {combo > 0 && (
                <div className="flex justify-between gap-4">
                  <span className="text-muted-foreground">콤보 기록</span>
                  <span className="font-mono text-secondary tabular-nums">
                    {combo}
                  </span>
                </div>
              )}
            </div>
          </div>
        </motion.div>
      )}

      <div className="w-full flex flex-col items-center gap-2">
        <p className="text-lg font-black text-primary tracking-tight">
          라운드 {roundNumber} / {totalRounds} · 리더보드
        </p>
      </div>

      <div className="w-full flex flex-col gap-3">
        {leaderboard.map((entry, idx) => {
          const isMe = entry.nickname === nickname;
          const speed = calcTypingSpeed(
            sentenceLength,
            entry.elapsedMs,
            entry.accuracy,
          );
          const s = rowStyle(isMe);

          return (
            <motion.div
              key={`${entry.nickname}-${idx}`}
              initial={{ x: -16, opacity: 0 }}
              animate={{ x: 0, opacity: 1 }}
              transition={{ delay: 0.06 + idx * 0.05 }}
              className={`flex items-center px-7 py-5 rounded-2xl ${s.bg} ${s.border} gap-5`}
            >
              <span
                className={`w-14 text-lg font-black tabular-nums shrink-0 ${s.rankColor}`}
              >
                {entry.rank}위
              </span>
              <span
                className={`flex-1 text-lg font-semibold truncate ${s.nameColor}`}
              >
                {isMe ? "나 (YOU)" : entry.nickname}
              </span>
              <span
                className={`text-lg font-mono tabular-nums shrink-0 ${s.speedColor}`}
              >
                {speed}타
              </span>
            </motion.div>
          );
        })}
      </div>

      <p className="mt-2 text-muted-foreground text-sm animate-pulse text-center">
        잠시 후 다음 라운드가 시작됩니다...
      </p>
    </motion.div>
  );
}
