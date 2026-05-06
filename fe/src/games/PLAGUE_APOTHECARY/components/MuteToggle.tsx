import { useEffect, useState } from 'react'

const STORAGE_KEY = 'plague-apothecary:muted'

interface MuteToggleProps {
  /** App.tsx의 bgmRef.current — null 가능. */
  bgm: HTMLAudioElement | null
}

/**
 * 우상단 음소거 토글. BGM volume을 0/저장된 baseline으로 토글 + localStorage 영속.
 * SFX는 짧은 1회 재생이라 토글 대상 X (필요 시 추후 확장).
 * DASH/HEXA의 MuteToggle과 동일 톤·위치.
 */
export function MuteToggle({ bgm }: MuteToggleProps) {
  const [muted, setMuted] = useState(() => localStorage.getItem(STORAGE_KEY) === 'true')

  useEffect(() => {
    if (!bgm) return
    // muted true: 즉시 0. false: App의 fade in이 채움 (여기선 unmute만 알림).
    if (muted) bgm.volume = 0
  }, [bgm, muted])

  const onClick = () => {
    setMuted((m) => {
      const next = !m
      localStorage.setItem(STORAGE_KEY, String(next))
      if (bgm) bgm.volume = next ? 0 : 0.35
      return next
    })
  }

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
        border: '1px solid rgba(212,160,106,0.35)',
        color: muted ? '#a89070' : '#ffd060',
        fontSize: 18,
        cursor: 'pointer',
        display: 'flex', alignItems: 'center', justifyContent: 'center',
        backdropFilter: 'blur(6px)',
      }}
    >
      {muted ? '🔇' : '🔊'}
    </button>
  )
}
