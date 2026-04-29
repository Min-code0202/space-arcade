import { motion } from "framer-motion";

interface FinalScreenProps {
  totalScore: number;
  nickname: string;
}

function getRankInfo(score: number): {
  rank: string;
  title: string;
  colorClass: string;
} {
  if (score >= 4000)
    return {
      rank: "S",
      title: "전설의 MZ인",
      colorClass: "text-primary drop-shadow-[0_0_15px_rgba(124,58,237,0.8)]",
    };
  if (score >= 3000)
    return { rank: "A", title: "MZ 고인물", colorClass: "text-secondary" };
  if (score >= 2000)
    return { rank: "B", title: "MZ 입문자", colorClass: "text-accent" };
  return {
    rank: "C",
    title: "어르신이세요?",
    colorClass: "text-destructive",
  };
}

export function FinalScreen({ totalScore, nickname }: FinalScreenProps) {
  const { rank, title, colorClass } = getRankInfo(totalScore);

  return (
    <motion.div
      initial={{ opacity: 0, y: 50 }}
      animate={{ opacity: 1, y: 0 }}
      className="flex flex-col items-center justify-center h-full p-6 text-center space-y-8 overflow-y-auto"
    >
      <h2 className="text-4xl font-bold text-muted-foreground">최종 결과</h2>
      <p className="text-xl text-foreground/70">{nickname}</p>

      <div className="bg-card p-10 rounded-3xl border border-border shadow-2xl flex flex-col items-center gap-6 relative overflow-hidden w-full max-w-sm">
        <div className="text-center">
          <p className="text-muted-foreground text-xl mb-2">랭크</p>
          <motion.div
            initial={{ scale: 0 }}
            animate={{ scale: 1 }}
            transition={{ type: "spring", bounce: 0.5, delay: 0.2 }}
            className={`text-9xl font-black ${colorClass}`}
          >
            {rank}
          </motion.div>
          <p className={`text-2xl mt-4 font-bold ${colorClass}`}>{title}</p>
        </div>

        <div className="w-full h-px bg-border my-2" />

        <div className="text-center">
          <p className="text-muted-foreground text-lg mb-1">최종 점수</p>
          <motion.p
            initial={{ scale: 0.5 }}
            animate={{ scale: 1 }}
            transition={{ type: "spring", bounce: 0.4, delay: 0.4 }}
            className="text-6xl font-mono font-bold text-foreground"
          >
            {totalScore}
          </motion.p>
        </div>
      </div>

      <p className="text-muted-foreground text-sm">
        게임이 종료되었습니다.
      </p>
    </motion.div>
  );
}
