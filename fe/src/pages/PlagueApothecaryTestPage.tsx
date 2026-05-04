// TEMPORARY — PLAGUE_APOTHECARY QA용 테스트 페이지.
// App.tsx를 socket=null로 마운트 → DEV mock matchInfo 경로로 자동 진행.
// 실제 프로덕션 흐름(ShellAdapter → App)과 동일한 컴포넌트 트리 — 이 파일을
// 삭제하고 App.tsx의 /test/plague-apothecary 라우트만 떼면 정확히 같은 동작.
//
// 접근: localhost:5173/test/plague-apothecary
import { useState } from 'react'
import App from '../games/PLAGUE_APOTHECARY/App'
import type { RankEntry } from '../types/game'

export default function PlagueApothecaryTestPage() {
  const [reloadKey, setReloadKey] = useState(0)
  const [endInfo, setEndInfo] = useState<{ score: number; ranking?: RankEntry[] } | null>(null)

  return (
    <div style={{
      position: 'fixed', inset: 0,
      background: '#000',
      color: '#fff',
      display: 'flex', flexDirection: 'column',
    }}>
      {/* 컨트롤 바 — 검수 후 이 div와 endInfo 박스 둘만 지우면 됨 */}
      <div style={{
        padding: '8px 16px',
        borderBottom: '1px solid rgba(212,160,106,0.2)',
        display: 'flex', gap: 12, alignItems: 'center',
        fontSize: 12, fontFamily: 'monospace',
        background: 'rgba(0,0,0,0.4)',
      }}>
        <strong style={{ color: '#d4a06a' }}>PLAGUE_APOTHECARY QA (TEMPORARY)</strong>
        <button
          onClick={() => { setEndInfo(null); setReloadKey((n) => n + 1) }}
          style={{
            padding: '4px 12px', borderRadius: 4,
            background: '#d4a06a', color: '#1a0e08', border: 'none',
            fontWeight: 700, cursor: 'pointer',
          }}
        >
          ▶ Restart
        </button>
        {endInfo && (
          <span style={{ marginLeft: 'auto', opacity: 0.85, color: '#ffd060' }}>
            onEnd → score={endInfo.score} · ranking={endInfo.ranking?.length ?? 0}명
          </span>
        )}
      </div>

      {/* 16:9 게임 박스 */}
      <div style={{
        flex: 1,
        display: 'flex', alignItems: 'center', justifyContent: 'center',
        padding: 12,
        containerType: 'size',
        minHeight: 0,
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
