// 3초 카운트다운 — play 시작 절대시각까지.
// 캔버스 위에 떠 있고 게임 입력은 받지 않는다 (FrogHopGame이 phase로 차단).

import { useEffect, useState } from "react";

interface Props {
  startAt: number; // play 시작 절대시각 (epoch ms)
}

export function ReadyOverlay({ startAt }: Props) {
  // READY_MS=3000이라 카운트다운은 3,2,1만 표시. 단, phase 전환 시점이 서버 시계 기준이고
  // ReadyOverlay는 Date.now() 사용이라 클라 시계가 살짝 늦으면 (startAt - Date.now()) > 3000 →
  // Math.ceil로 4가 잠깐 보일 수 있음. cap 3으로 차단.
  const compute = () =>
    Math.min(3, Math.max(0, Math.ceil((startAt - Date.now()) / 1000)));
  const [remain, setRemain] = useState(compute);
  useEffect(() => {
    const t = setInterval(() => setRemain(compute()), 80);
    return () => clearInterval(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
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
