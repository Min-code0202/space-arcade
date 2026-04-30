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

/** Typing-Battle.zip `RoundResultScreen` 점수 카드 + 멀티플레이 리더보드. */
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

  const baseScore = Math.round(acc * 100);
  const comboBonus = combo >= 2 ? (combo - 1) * 20 : 0;
  const timeBonus = Math.max(
    0,
    Math.round(roundScore - baseScore - comboBonus),
  );

  return (
    <motion.div
      initial={{ opacity: 0, scale: 0.8 }}
      animate={{ opacity: 1, scale: 1 }}
      exit={{ opacity: 0, scale: 1.2 }}
      className="flex flex-col items-center h-full w-full max-w-2xl mx-auto px-6 pt-8 pb-12 gap-8 overflow-y-auto"
    >
      {!personalResult && leaderboard.length > 0 && (
        <p className="text-sm text-muted-foreground text-center -mt-2 max-w-md leading-relaxed">
          이 라운드에 제출하지 않았거나 결과 수신 전이면 개인 점수 카드는 숨겨집니다. 아래는
          방 전체 순위예요.
        </p>
      )}
      {personalResult && (
        <motion.div
          initial={{ y: -50, opacity: 0 }}
          animate={{ y: 0, opacity: 1 }}
          className="w-full max-w-md"
        >
          <motion.h2
            className={`text-6xl font-bold mb-8 text-center ${
              isSuccess ? "text-accent" : "text-destructive"
            }`}
          >
            {isSuccess ? "성공!" : "실패..."}
          </motion.h2>

          <div className="bg-card p-8 rounded-2xl border border-border shadow-2xl w-full space-y-6">
            <div className="text-center mb-6">
              <p className="text-muted-foreground mb-1">정확도</p>
              <p className="text-5xl font-mono font-bold text-primary">
                {Math.round(acc)}%
              </p>
            </div>

            <div className="space-y-3 text-lg">
              <div className="flex justify-between">
                <span className="text-muted-foreground">기본 점수</span>
                <span className="font-mono">{baseScore}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-muted-foreground">스피드 보너스</span>
                <span className="font-mono text-secondary">+{timeBonus}</span>
              </div>
              {combo >= 2 && (
                <div className="flex justify-between">
                  <span className="text-muted-foreground">
                    콤보 보너스 ({combo}연속)
                  </span>
                  <span className="font-mono text-primary">+{comboBonus}</span>
                </div>
              )}
            </div>

            <div className="pt-6 border-t border-border mt-6">
              <div className="flex justify-between items-center">
                <span className="text-xl font-bold">라운드 합계</span>
                <motion.span
                  initial={{ scale: 1 }}
                  animate={{ scale: [1, 1.2, 1] }}
                  transition={{ delay: 0.5 }}
                  className="text-4xl font-mono font-bold text-accent"
                >
                  {roundScore}
                </motion.span>
              </div>
            </div>
          </div>
        </motion.div>
      )}

      <div className="w-full flex flex-col items-center gap-2">
        <span className="mz-typing-on-air-badge">MZ 타이핑 · 이 판 라이브</span>
        <p className="text-lg font-black text-primary tracking-tight">
          라운드 {roundNumber} / {totalRounds} · 동시 접속 기준 순위
        </p>
        <p className="text-xs text-muted-foreground text-center max-w-sm leading-relaxed">
          다른 미니게임 점수와 합산되지 않습니다. 이번 MZ 타이핑 세션만의 순위예요.
        </p>
      </div>

      <div className="w-full flex flex-col gap-3">
        {leaderboard.length === 0 ? (
          <p className="text-center text-muted-foreground text-sm py-6">
            멀티플 순위를 불러오는 중…
          </p>
        ) : (
          leaderboard.map((entry, idx) => {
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
