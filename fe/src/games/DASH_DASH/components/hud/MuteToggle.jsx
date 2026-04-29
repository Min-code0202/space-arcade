import { useEffect, useState } from 'react';

const STORAGE_KEY = 'dash-dash:muted';

/**
 * 우상단 음소거 토글. 클릭 시 SoundManager.toggleMute() 호출 + localStorage 영속.
 * audioCtx unlock 전에 클릭하면 상태만 저장됨 (실제 적용은 첫 키 입력 후 unlock 시 동기화).
 */
export function MuteToggle({ soundManager }) {
  const [muted, setMuted] = useState(() => localStorage.getItem(STORAGE_KEY) === 'true');

  useEffect(() => {
    if (!soundManager) return;
    // unlock 전엔 ctx 없어 toggleMute가 no-op이지만 muted 플래그는 저장됨.
    if (soundManager.muted !== muted) soundManager.toggleMute();
  }, [soundManager, muted]);

  const onClick = () => {
    setMuted((m) => {
      const next = !m;
      localStorage.setItem(STORAGE_KEY, String(next));
      return next;
    });
  };

  return (
    <button
      onClick={onClick}
      title={muted ? '음소거 해제' : '음소거'}
      style={{
        position: 'absolute',
        top: 12, right: 12,
        zIndex: 30,
        width: 36, height: 36,
        borderRadius: 8,
        background: 'rgba(0,0,0,0.45)',
        border: '1px solid rgba(255,255,255,0.18)',
        color: muted ? '#a89070' : '#ffe080',
        fontSize: 18,
        cursor: 'pointer',
        display: 'flex', alignItems: 'center', justifyContent: 'center',
        backdropFilter: 'blur(6px)',
      }}
    >
      {muted ? '🔇' : '🔊'}
    </button>
  );
}
