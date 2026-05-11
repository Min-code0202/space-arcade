// 3초 카운트다운 — play 시작 절대시각까지.
// 캔버스 위에 떠 있고 게임 입력은 받지 않는다 (FrogHopGame이 phase로 차단).

import { useEffect, useState } from "react";

interface Props {
  startAt: number; // play 시작 절대시각 (epoch ms)
}

export function ReadyOverlay({ startAt }: Props) {
  const [remain, setRemain] = useState(() =>
    Math.max(0, Math.ceil((startAt - Date.now()) / 1000)),
  );
  useEffect(() => {
    const t = setInterval(() => {
      setRemain(Math.max(0, Math.ceil((startAt - Date.now()) / 1000)));
    }, 80);
    return () => clearInterval(t);
  }, [startAt]);

  const display = remain <= 0 ? "GO!" : String(remain);

  return (
    <div
      style={{
        position: "absolute",
        inset: 0,
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        pointerEvents: "none",
        zIndex: 25,
      }}
    >
      <div
        key={display}
        style={{
          fontSize: 140,
          fontWeight: 900,
          color: display === "GO!" ? "#7be3c7" : "#ffd166",
          textShadow: "0 0 24px rgba(0,0,0,0.6), 0 4px 18px rgba(0,0,0,0.5)",
          fontFamily: "Pretendard, sans-serif",
          animation: "frog-ready-pop 0.5s ease-out",
        }}
      >
        {display}
      </div>
      <style>{`
        @keyframes frog-ready-pop {
          0% { transform: scale(0.6); opacity: 0; }
          40% { transform: scale(1.15); opacity: 1; }
          100% { transform: scale(1); opacity: 1; }
        }
      `}</style>
    </div>
  );
}
