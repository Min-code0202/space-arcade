import { motion } from "framer-motion";

interface WaitingScreenProps {
  connected: boolean;
  nickname: string;
}

export function WaitingScreen({ connected, nickname }: WaitingScreenProps) {
  return (
    <motion.div
      initial={{ opacity: 0, scale: 0.9 }}
      animate={{ opacity: 1, scale: 1 }}
      exit={{ opacity: 0, scale: 1.1 }}
      className="relative flex flex-col items-center justify-center h-full p-6 text-center space-y-10 overflow-y-auto mz-typing-wait-beat"
    >
      <div className="space-y-4">
        <motion.h1
          animate={{ y: [0, -10, 0] }}
          transition={{ repeat: Infinity, duration: 2, ease: "easeInOut" }}
          className="text-6xl md:text-8xl font-bold tracking-tighter text-transparent bg-clip-text bg-gradient-to-r from-primary via-secondary to-accent drop-shadow-[0_0_15px_rgba(124,58,237,0.5)]"
        >
          MZ 타자배틀
        </motion.h1>
        <p className="text-xl text-muted-foreground font-mono">
          당신의 MZ력을 증명하라
        </p>
        <p className="text-sm text-muted-foreground/90 max-w-md mx-auto leading-relaxed">
          한글 타자 × 클럽 레이브 사운드 · <strong className="text-primary">140 BPM</strong> 비트에 맞춘{" "}
          <strong className="text-secondary">30초 리듬 타이핑</strong> (총 2라운드)
        </p>
      </div>

      <div className="bg-card p-8 rounded-2xl border border-border shadow-2xl w-full max-w-md space-y-4">
        <p className="text-muted-foreground text-sm">참가자</p>
        <p className="text-3xl font-bold text-primary">{nickname}</p>

        <div className="pt-4 border-t border-border">
          {connected ? (
            <div className="flex flex-col items-center gap-2">
              <div className="flex items-center justify-center gap-3">
                <motion.div
                  animate={{ scale: [1, 1.3, 1] }}
                  transition={{
                    repeat: Infinity,
                    duration: 60 / 140,
                    ease: "easeInOut",
                  }}
                  className="w-3 h-3 rounded-full bg-accent"
                />
                <p className="text-accent font-semibold">
                  서버에 연결됨 — 라운드 시작 신호 대기 중...
                </p>
              </div>
              <p className="text-muted-foreground text-xs max-w-xs leading-relaxed">
                방장이 게임을 시작한 뒤 슬롯·포탈을 거치면 첫 라운드가 열립니다. 무대 연출은{" "}
                <span className="text-foreground/90">140 BPM</span>에 동기화됩니다.
              </p>
            </div>
          ) : (
            <div className="flex items-center justify-center gap-3">
              <motion.div
                animate={{ opacity: [1, 0.3, 1] }}
                transition={{ repeat: Infinity, duration: 1 }}
                className="w-3 h-3 rounded-full bg-muted-foreground"
              />
              <p className="text-muted-foreground">서버에 연결 중...</p>
            </div>
          )}
        </div>
      </div>

      <div className="bg-card p-6 rounded-xl border border-border max-w-md w-full shadow-xl">
        <h2 className="text-xl font-bold mb-4 text-primary">게임 룰</h2>
        <ul className="text-left space-y-3 text-card-foreground/80 text-sm">
          <li className="flex items-start gap-2">
            <span className="text-accent shrink-0">✓</span>
            <span>비트에 맞춰 제시된 단어를 정확히 입력하세요 (타격마다 소리·빛 피드백)</span>
          </li>
          <li className="flex items-start gap-2">
            <span className="text-secondary shrink-0">✓</span>
            <span>라운드당 30초 · 단어는 Enter로 넘기고 남은 시간이 보너스에 반영됩니다</span>
          </li>
          <li className="flex items-start gap-2">
            <span className="text-primary shrink-0">✓</span>
            <span>단어마다 80% 이상이면 콤보 스트릭 — 연속 보너스!</span>
          </li>
          <li className="flex items-start gap-2">
            <span className="text-destructive shrink-0">✓</span>
            <span>시간 종료 시 미입력 분은 자동 제출됩니다</span>
          </li>
        </ul>
      </div>
    </motion.div>
  );
}
