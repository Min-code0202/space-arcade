// RA_FALL 단독 테스트 페이지 — 로그인/소켓 없이 게임만 검증.
// App.tsx를 socket=null로 마운트 → DEV mock matchInfo 경로로 자동 진행.
// 자산은 fe/public/ra_fall_dist/(import.meta.env.DEV)에서 로컬 fetch.
//
// 접근: localhost:5173/test/ra-fall
// 검수 끝나면 이 파일 + App.tsx의 /test/ra-fall 라우트 + RA_FALL App.tsx의 socket nullable + DEV mock 블록 삭제.
import { useState } from 'react'
import App from '../games/RA_FALL/App'
import type { RankEntry } from '../types/game'

export default function RaFallTestPage() {
  const [reloadKey, setReloadKey] = useState(0)
  const [endInfo, setEndInfo] = useState<{ score: number; ranking?: RankEntry[] } | null>(null)

  return (
    <div style={{
      position: 'fixed', inset: 0,
      background: '#000', color: '#fff',
      display: 'flex', flexDirection: 'column',
    }}>
      <div style={{
        padding: '8px 16px',
        borderBottom: '1px solid rgba(212,170,90,0.2)',
        display: 'flex', gap: 12, alignItems: 'center',
        fontSize: 12, fontFamily: 'monospace',
        background: 'rgba(0,0,0,0.4)',
      }}>
        <strong style={{ color: '#d4a857' }}>RA_FALL TEST</strong>
        <button
          onClick={() => { setEndInfo(null); setReloadKey((n) => n + 1) }}
          style={{
            padding: '4px 12px', borderRadius: 4,
            background: '#d4a857', color: '#1a0e08', border: 'none',
            fontWeight: 700, cursor: 'pointer',
          }}
        >▶ Restart</button>
        <span style={{ opacity: 0.6 }}>?debug=1로 진단 텍스트 토글</span>
        {endInfo && (
          <span style={{ marginLeft: 'auto', opacity: 0.85, color: '#ffd86b' }}>
            onEnd → score={endInfo.score} · ranking={endInfo.ranking?.length ?? 0}명
          </span>
        )}
      </div>

      <div style={{
        flex: 1,
        display: 'flex', alignItems: 'center', justifyContent: 'center',
        padding: 12, containerType: 'size', minHeight: 0,
      }}>
        <div style={{
          position: 'relative',
          aspectRatio: '16 / 9',
          width: 'min(100cqw, calc(100cqh * 16 / 9))',
          height: 'min(100cqh, calc(100cqw * 9 / 16))',
          overflow: 'hidden',
          boxShadow: '0 0 40px rgba(0,0,0,0.8)',
          borderRadius: 8,
        }}>
          <App
            key={reloadKey}
            roomId="dev-room"
            myNickname="나"
            socket={null}
            onEnd={(score, ranking) => setEndInfo({ score, ranking })}
          />
        </div>
      </div>
    </div>
  )
}
