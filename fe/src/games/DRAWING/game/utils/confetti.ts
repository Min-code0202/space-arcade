import confetti from "canvas-confetti";

// 딸기우유 팔레트.
const PARTY_COLORS = ["#ff6b9d", "#ffd93d", "#6bcb77", "#87ceeb", "#ffb347"];

/** 80% 처음 도달 시 — 작은 burst (캔버스 위쪽에서). */
export function fireSmallBurst(): void {
  confetti({
    particleCount: 60,
    spread: 60,
    startVelocity: 35,
    origin: { x: 0.5, y: 0.4 },
    colors: PARTY_COLORS,
    scalar: 0.85,
  });
}

/** 라운드 결과 A 등급 — 중간 burst. */
export function fireMediumBurst(): void {
  confetti({
    particleCount: 120,
    spread: 80,
    startVelocity: 45,
    origin: { x: 0.5, y: 0.45 },
    colors: PARTY_COLORS,
  });
}

/** 라운드 결과 S 등급 또는 게임 종료 만점급 — 큰 burst 양쪽. */
export function fireBigBurst(): void {
  const defaults = { spread: 80, startVelocity: 55, colors: PARTY_COLORS };
  confetti({ ...defaults, particleCount: 100, origin: { x: 0.25, y: 0.55 } });
  confetti({ ...defaults, particleCount: 100, origin: { x: 0.75, y: 0.55 } });
  confetti({ ...defaults, particleCount: 80, origin: { x: 0.5, y: 0.35 } });
}
