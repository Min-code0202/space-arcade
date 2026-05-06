import { useEffect, useState } from 'react'

const STORAGE_KEY = 'ra-fall:muted'

interface MuteToggleProps { bgm: HTMLAudioElement | null }

export function MuteToggle({ bgm }: MuteToggleProps) {
  const [muted, setMuted] = useState(() => localStorage.getItem(STORAGE_KEY) === 'true')

  useEffect(() => {
    if (!bgm) return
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
        position: 'absolute', top: 12, right: 12, zIndex: 30,
        width: 36, height: 36, borderRadius: 8,
        background: 'rgba(0,0,0,0.45)',
        border: '1px solid rgba(212,170,90,0.35)',
        color: muted ? '#a89070' : '#ffd86b',
        fontSize: 18, cursor: 'pointer',
        display: 'flex', alignItems: 'center', justifyContent: 'center',
        backdropFilter: 'blur(6px)',
      }}
    >{muted ? '🔇' : '🔊'}</button>
  )
}
