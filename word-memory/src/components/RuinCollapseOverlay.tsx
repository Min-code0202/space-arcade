import { useEffect, useState } from 'react';

/**
 * 비석 붕괴 연출 overlay
 *
 * [핵심 원칙]
 *   - pointer-events: none (CSS) → 입력창 조작을 절대 막지 않음
 *   - 1.5초 후 자동 언마운트 → DOM에 남아서 GPU 낭비 X
 *   - 연출 길이가 플레이어마다 달라도 게임 로직에는 영향 0
 *
 * [애니메이션]
 *   - 돌조각들이 중력으로 떨어지는 효과 (CSS keyframes)
 *   - 추후 파티클 라이브러리 붙일 때도 이 컴포넌트만 교체하면 됨
 */
export function RuinCollapseOverlay() {
  const [visible, setVisible] = useState(true);

  useEffect(() => {
    const t = setTimeout(() => setVisible(false), 1500);
    return () => clearTimeout(t);
  }, []);

  if (!visible) return null;

  return (
    <div className="wm-collapse-overlay" aria-hidden="true">
      {/* 12개 돌조각 - 각각 다른 애니메이션 delay로 자연스럽게 */}
      {Array.from({ length: 12 }).map((_, i) => (
        <div
          key={i}
          className="wm-stone-chunk"
          style={{
            left: `${(i * 8.3) % 100}%`,
            animationDelay: `${i * 0.05}s`,
          }}
        />
      ))}
      {/* 먼지 구름 */}
      <div className="wm-dust-cloud" />
    </div>
  );
}