// ── 피격 붉은 플래시 ─────────────────────────────
// missCount 가 증가할 때마다 key 로 리셋되어 애니메이션 재생
export function HitFlash({ missCount, hitFlash }) {
  if (!hitFlash) return null;
  return (
    <div key={missCount} style={{
      position: 'absolute', inset: 0,
      background: 'rgba(220,15,0,0.30)',
      animation: 'hitFlash 0.55s ease-out forwards',
      zIndex: 40,
    }} />
  );
}
