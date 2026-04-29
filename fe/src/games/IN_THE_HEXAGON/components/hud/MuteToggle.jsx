import { useEffect, useState } from 'react';

const STORAGE_KEY = 'in-the-hexagon:muted';

/**
 * 우상단 음소거 토글 — SoundManager(SFX) + AudioManager(BGM) 둘 다 토글.
 * localStorage 영속.
 */
export function MuteToggle({ soundManager, audioManager }) {
  const [muted, setMuted] = useState(() => localStorage.getItem(STORAGE_KEY) === 'true');

  useEffect(() => {
    if (soundManager && soundManager.muted !== muted) soundManager.toggleMute();
    if (audioManager && audioManager.muted !== muted) audioManager.toggleMute();
  }, [soundManager, audioManager, muted]);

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
        color: muted ? '#506878' : '#a0d8f0',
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
