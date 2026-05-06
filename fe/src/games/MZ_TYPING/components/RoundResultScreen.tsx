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

const TOP_N = 5;

function matchedWords(entry: TypingEndEntry): number {
  if (
    typeof entry.matchedWordCount === "number" &&
    Number.isFinite(entry.matchedWordCount)
  ) {
    return Math.max(0, Math.round(entry.matchedWordCount));
  }
  if (typeof entry.score === "number" && Number.isFinite(entry.score)) {
    return Math.max(0, Math.round(entry.score));
  }
  return 0;
}

function isMeRow(
  entry: TypingEndEntry,
  nickname: string,
  fullLeaderboard: TypingEndEntry[],
): boolean {
  return (
    entry.nickname === nickname ||
    (nickname.trim() !== "" &&
      entry.nickname === "익명" &&
      fullLeaderboard.length === 1)
  );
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

/** 라운드 종료 후 멀티플레이 순위(리더보드만). 상위 5명 + (필요 시) 본인 행. */
export function RoundResultScreen({
  nickname,
  leaderboard,
  roundNumber,
  totalRounds,
  targetCharCount: _targetCharCount,
  roomCumulativeScore,
}: RoundResultScreenProps) {
  const sorted = [...leaderboard].sort((a, b) => a.rank - b.rank);
  const topRows = sorted.slice(0, TOP_N);
  const myEntry = sorted.find((e) => isMeRow(e, nickname, leaderboard));
  const meInTop =
    myEntry != null && topRows.some((e) => isMeRow(e, nickname, leaderboard));
  const showMeSeparate = myEntry != null && !meInTop;

  return (
    <motion.div
      initial={{ opacity: 0, scale: 0.98 }}
      animate={{ opacity: 1, scale: 1 }}
      exit={{ opacity: 0, scale: 1.02 }}
      transition={{ duration: 0.14, ease: [0.22, 1, 0.36, 1] }}
      className="flex flex-col items-center h-full w-full max-w-2xl mx-auto px-6 pt-8 pb-12 gap-6 overflow-hidden"
    >
      <div className="w-full flex flex-col items-center gap-2 shrink-0">
        <p className="text-2xl md:text-3xl font-black text-primary tracking-tight">
          라운드 {roundNumber} / {totalRounds} 순위
        </p>
        {sorted.length > TOP_N && (
          <p className="text-xs font-medium text-muted-foreground">
            상위 {TOP_N}명 표시
          </p>
        )}
        {roomCumulativeScore > 0 && (
          <p className="text-sm font-medium text-muted-foreground tabular-nums">
            방 누적 점수 {Math.round(roomCumulativeScore)}점
          </p>
        )}
      </div>

      <div className="w-full flex flex-col gap-3 min-h-0 shrink">
        {sorted.length > 0 && (
          <div className="flex items-center px-7 pb-1 text-xs font-medium text-muted-foreground uppercase tracking-wide gap-5 shrink-0">
            <span className="w-14 shrink-0">순위</span>
            <span className="flex-1">닉네임</span>
            <span className="shrink-0 tabular-nums">맞힌 개수</span>
          </div>
        )}
        {sorted.length === 0 ? (
          <p className="text-center text-muted-foreground text-sm py-6">
            아직 집계된 순위가 없습니다.
          </p>
        ) : (
          <>
            {topRows.map((entry, idx) => {
              const isMe = isMeRow(entry, nickname, leaderboard);
              const s = rowStyle(isMe);
              const mw = matchedWords(entry);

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
                    {mw}개
                  </span>
                </motion.div>
              );
            })}

            {showMeSeparate && myEntry && (
              <>
                <div className="flex items-center gap-2 px-2 pt-4 pb-1 shrink-0">
                  <div className="h-px flex-1 bg-border" />
                  <span className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
                    내 순위
                  </span>
                  <div className="h-px flex-1 bg-border" />
                </div>
                <motion.div
                  key={`me-${myEntry.rank}`}
                  initial={{ x: -16, opacity: 0 }}
                  animate={{ x: 0, opacity: 1 }}
                  transition={{ delay: 0.06 + topRows.length * 0.05 }}
                  className="flex items-center px-7 py-5 rounded-2xl bg-primary/10 border border-primary/50 gap-5"
                >
                  <span className="w-14 text-lg font-black tabular-nums shrink-0 text-primary">
                    {myEntry.rank}위
                  </span>
                  <span className="flex-1 text-lg font-semibold truncate text-primary">
                    나 (YOU)
                  </span>
                  <span className="text-lg font-mono tabular-nums shrink-0 text-primary">
                    {matchedWords(myEntry)}개
                  </span>
                </motion.div>
              </>
            )}
          </>
        )}
      </div>

      {roundNumber < totalRounds && (
        <p className="mt-2 text-muted-foreground text-sm text-center leading-relaxed shrink-0">
          잠시 후 다음 라운드가 시작됩니다.
        </p>
      )}
    </motion.div>
  );
}
