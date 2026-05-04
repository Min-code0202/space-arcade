import { motion } from "framer-motion";
import type { TypingEndEntry } from "../socket/types";

interface RoundResultScreenProps {
  nickname: string;
  leaderboard: TypingEndEntry[];
  roundNumber: number;
  totalRounds: number;
  /** 라운드 제시 단어를 공백 없이 이었을 때의 총 글자 수(코드포인트). */
  targetCharCount: number;
  /** GAME_INTERMEDIATE_RANK 기준 방 Redis 누적(순위 환산 합). */
  roomCumulativeScore: number;
}

/**
 * 레거시 폴백: 제시 글자 수 × 정확도%. (신규 BE는 제출 시 단어별 집계한 맞힌 글자 수를 내려준다.)
 */
function estimatedCorrectCharCount(
  targetCharCount: number,
  accuracyPercent: number,
): number {
  if (targetCharCount <= 0) return 0;
  const raw = Math.round((targetCharCount * accuracyPercent) / 100);
  return Math.min(targetCharCount, Math.max(0, raw));
}

function rowStyle(isMe: boolean) {
  if (isMe) {
    return {
      bg: "bg-primary/10",
      border: "border border-primary/50",
      rankColor: "text-primary",
      nameColor: "text-primary font-bold",
      statColor: "text-primary",
    };
  }
  return {
    bg: "bg-card",
    border: "border border-border",
    rankColor: "text-muted-foreground",
    nameColor: "text-foreground",
    statColor: "text-muted-foreground",
  };
}

/** 라운드 종료 후 멀티플레이 순위(리더보드만). */
export function RoundResultScreen({
  nickname,
  leaderboard,
  roundNumber,
  totalRounds,
  targetCharCount,
  roomCumulativeScore,
}: RoundResultScreenProps) {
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
        {roomCumulativeScore > 0 && (
          <p className="text-sm font-medium text-muted-foreground tabular-nums">
            방 누적 점수 {Math.round(roomCumulativeScore)}점
          </p>
        )}
      </div>

      <div className="w-full flex flex-col gap-3">
        {leaderboard.length > 0 && (
          <div className="flex items-center px-7 pb-1 text-xs font-medium text-muted-foreground uppercase tracking-wide gap-5">
            <span className="w-14 shrink-0">순위</span>
            <span className="flex-1">닉네임</span>
            <span className="shrink-0 tabular-nums">맞힌 개수</span>
          </div>
        )}
        {leaderboard.length === 0 ? (
          <p className="text-center text-muted-foreground text-sm py-6">
            아직 집계된 순위가 없습니다.
          </p>
        ) : (
          leaderboard.map((entry, idx) => {
            const isMe =
              entry.nickname === nickname ||
              (nickname.trim() !== "" &&
                entry.nickname === "익명" &&
                leaderboard.length === 1);
            const s = rowStyle(isMe);
            const correctChars =
              typeof entry.correctCharCount === "number" &&
              Number.isFinite(entry.correctCharCount)
                ? Math.max(0, Math.round(entry.correctCharCount))
                : estimatedCorrectCharCount(targetCharCount, entry.accuracy);

            return (
              <motion.div
                key={`lb-${entry.rank}-${idx}`}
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
                  className={`text-lg font-mono tabular-nums shrink-0 ${s.statColor}`}
                >
                  {correctChars}개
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
