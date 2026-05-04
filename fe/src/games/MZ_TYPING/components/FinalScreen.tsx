import { motion } from "framer-motion";

interface FinalScreenProps {
  totalScore: number;
  nickname: string;
}

/** Typing-Battle.zip `GameOverScreen`과 동일 랭크/레이아웃 + DJ 세트 종료 카피. */
export function FinalScreen({ totalScore, nickname }: FinalScreenProps) {
  let rank = "C";
  let rankTitle = "어르신이세요?";
  let rankColor = "text-destructive";

  // 누적 점수는 방 Redis 합산(미니게임별 순위 환산 N−rank+1 등) — raw 타이핑 만점과 스케일이 다름.
  if (totalScore >= 40) {
    rank = "S";
    rankTitle = "전설의 MZ인";
    rankColor = "text-primary drop-shadow-[0_0_15px_rgba(124,58,237,0.8)]";
  } else if (totalScore >= 24) {
    rank = "A";
    rankTitle = "MZ 고인물";
    rankColor = "text-secondary";
  } else if (totalScore >= 12) {
    rank = "B";
    rankTitle = "MZ 입문자";
    rankColor = "text-accent";
  }

  return (
    <motion.div
      initial={{ opacity: 0, y: 50 }}
      animate={{ opacity: 1, y: 0 }}
      className="flex flex-col items-center justify-center h-full p-6 text-center space-y-8 overflow-y-auto"
    >
      <span className="mz-typing-on-air-badge">set end</span>
      <h2 className="text-4xl font-bold text-muted-foreground">최종 결과</h2>
      <p className="text-xl text-foreground/80 font-mono tracking-wide">
        DJ <span className="text-primary font-bold">{nickname}</span>
      </p>

      <div className="bg-card p-10 rounded-3xl border border-border shadow-2xl flex flex-col items-center gap-6 relative overflow-hidden w-full max-w-md">
        <div className="text-center">
          <p className="text-muted-foreground text-xl mb-2">랭크</p>
          <motion.div
            initial={{ scale: 0 }}
            animate={{ scale: 1 }}
            transition={{ type: "spring", bounce: 0.5, delay: 0.2 }}
            className={`text-9xl font-black ${rankColor}`}
          >
            {rank}
          </motion.div>
          <p className={`text-2xl mt-4 font-bold ${rankColor}`}>{rankTitle}</p>
        </div>

        <div className="w-full h-px bg-border my-2" />

        <div className="text-center">
          <p className="text-muted-foreground text-lg mb-1">최종 점수</p>
          <p className="text-6xl font-mono font-bold text-foreground tabular-nums">
            {totalScore}
          </p>
        </div>
      </div>

      <p className="text-muted-foreground text-sm max-w-sm leading-relaxed">
        멀티플레이 세트가 끝났습니다. 곧 방이 다음 차원으로 넘어갑니다.
      </p>
    </motion.div>
  );
}
