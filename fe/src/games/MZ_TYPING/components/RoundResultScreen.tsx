import { motion } from "framer-motion";
import type { TypingEndEntry } from "../socket/types";

interface RoundResultScreenProps {
  nickname: string;
  leaderboard: TypingEndEntry[];
  roundNumber: number;
  totalRounds: number;
  /** 라운드 제시 단어를 공백 없이 이었을 때의 총 글자 수(코드포인트). */
  targetCharCount: number;
}

/** 분당 정타 글자 수(한글·혼합 공통: 대상 글자 수 × 정확도% / 경과 분). */
function calcTypingSpeedPerMinute(
  targetCharCount: number,
  elapsedMs: number,
  accuracyPercent: number,
): number {
  if (elapsedMs <= 0 || targetCharCount <= 0) return 0;
  const correctChars = Math.round((targetCharCount * accuracyPercent) / 100);
  const clamped = Math.min(targetCharCount, Math.max(0, correctChars));
  return Math.round((clamped * 60000) / elapsedMs);
}

/** 리더보드에 올라온 인원 기준 분당 타수 산술 평균(라운드 공통 표시값). */
function averageRoundTypingSpeed(
  targetCharCount: number,
  entries: TypingEndEntry[],
): number {
  if (entries.length === 0) return 0;
  let sum = 0;
  for (const e of entries) {
    sum += calcTypingSpeedPerMinute(
      targetCharCount,
      e.elapsedMs,
      e.accuracy,
    );
  }
  return Math.round(sum / entries.length);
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

/** 라운드 종료 후 멀티플레이 순위(리더보드만). */
export function RoundResultScreen({
  nickname,
  leaderboard,
  roundNumber,
  totalRounds,
  targetCharCount,
}: RoundResultScreenProps) {
  const roundAverageSpeed = averageRoundTypingSpeed(
    targetCharCount,
    leaderboard,
  );

  return (
    <motion.div
      initial={{ opacity: 0, scale: 0.8 }}
      animate={{ opacity: 1, scale: 1 }}
      exit={{ opacity: 0, scale: 1.2 }}
      className="flex flex-col items-center h-full w-full max-w-2xl mx-auto px-6 pt-8 pb-12 gap-8 overflow-y-auto"
    >
      <div className="w-full flex flex-col items-center gap-2">
        <p className="text-2xl md:text-3xl font-black text-primary tracking-tight">
          라운드 {roundNumber} / {totalRounds} 순위
        </p>
      </div>

      <div className="w-full flex flex-col gap-3">
        {leaderboard.length === 0 ? (
          <p className="text-center text-muted-foreground text-sm py-6">
            아직 집계된 순위가 없습니다.
          </p>
        ) : (
          leaderboard.map((entry, idx) => {
            const isMe = entry.nickname === nickname;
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
                  {roundAverageSpeed}타
                </span>
              </motion.div>
            );
          })
        )}
      </div>

      {roundNumber < totalRounds && (
        <p className="mt-2 text-muted-foreground text-sm text-center leading-relaxed">
          잠시 후 다음 라운드가 시작됩니다.
        </p>
      )}
    </motion.div>
  );
}
