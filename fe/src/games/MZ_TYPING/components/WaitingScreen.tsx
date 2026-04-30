import { motion } from "framer-motion";

interface WaitingScreenProps {
  connected: boolean;
  nickname: string;
}

/** Typing-Battle.zip `HomeScreen` 레이아웃 + DJ 부스 컨셉 (멀티: 시작 버튼 없음). */
export function WaitingScreen({ connected, nickname }: WaitingScreenProps) {
  return (
    <motion.div
      initial={{ opacity: 0, scale: 0.9 }}
      animate={{ opacity: 1, scale: 1 }}
      exit={{ opacity: 0, scale: 1.1 }}
      className="relative flex flex-col items-center justify-center h-full min-h-0 pt-20 pb-10 px-6 text-center space-y-10 overflow-y-auto"
    >
      <div className="mz-typing-dj-decks" aria-hidden>
        <span className="mz-typing-dj-platter mz-typing-dj-platter--a" />
        <span className="mz-typing-dj-platter mz-typing-dj-platter--b" />
        <span className="mz-typing-dj-mixer" />
      </div>

      <div className="space-y-4 relative z-[1]">
        <span className="mz-typing-on-air-badge mb-2 inline-block">DJ booth</span>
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
          오늘 당신은 <strong className="text-secondary">셋 리스트</strong>를 쌓는 DJ.
          비트에 맞춰 단어를 믹스하세요.
        </p>
      </div>

      <div className="bg-card p-8 rounded-2xl border border-border shadow-2xl w-full max-w-md space-y-4 relative z-[1]">
        <p className="text-muted-foreground text-sm">부스 네임</p>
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
                방장이 게임을 시작하면 슬롯·포탈 뒤 첫 트랙이 틀어집니다. 모든 DJ가
                같은 큐에 올라오면 라이브가 열립니다.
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

      <div className="bg-card p-6 rounded-xl border border-border max-w-md w-full shadow-xl relative z-[1]">
        <h2 className="text-2xl font-bold mb-4 text-primary">게임 룰</h2>
        <ul className="text-left space-y-3 text-card-foreground/80">
          <li className="flex items-center gap-2">
            <span className="text-accent">✓</span>
            화면에 나오는 문장을 똑같이 입력하세요
          </li>
          <li className="flex items-center gap-2">
            <span className="text-secondary">✓</span>
            빠를수록 더 많은 점수를 얻습니다
          </li>
          <li className="flex items-center gap-2">
            <span className="text-primary">✓</span>
            80% 이상 정확도로 연속 성공하면 콤보 보너스!
          </li>
          <li className="flex items-center gap-2">
            <span className="text-destructive">✓</span>
            시간이 다 되면 강제 제출됩니다
          </li>
        </ul>
      </div>
    </motion.div>
  );
}
