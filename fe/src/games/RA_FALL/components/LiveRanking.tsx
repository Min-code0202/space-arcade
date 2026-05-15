import { FONT_DISPLAY, FONT_NUMERIC, COLOR, PANEL_BORDER } from '../tokens'

interface LiveRankingEntry {
  nickname: string
  score: number
  rank: number
}

interface LiveRankingProps {
  entries: LiveRankingEntry[] | null
  myNickname: string
}

export function LiveRanking({ entries, myNickname }: LiveRankingProps) {
  if (!entries || entries.length === 0) return null

  // TOP 5 + 본인 (본인이 6등 이상이면 별도 row 추가) — 100명 방에서 스크롤 부담 없게.
  const myEntry = entries.find((e) => e.nickname === myNickname) ?? null
  const displayed = !myEntry || myEntry.rank <= 5
    ? entries.slice(0, 5)
    : [...entries.slice(0, 5), myEntry]

  return (
    <aside style={{
      // 캔버스가 16:9 박스 거의 전체 사용 → LiveRanking은 좌상단(HUD 바로 아래)에
      // 컴팩트 오버레이로. 게임 영역(우측 표적)을 가리지 않게 좌측 상단 점유.
      position: 'absolute', left: '1.2cqw', top: '10cqh',
      width: 168, padding: '10px 10px',
      background: 'linear-gradient(180deg, rgba(48,28,10,0.92), rgba(20,10,4,0.96))',
      border: `1px solid ${PANEL_BORDER}`,
      borderRadius: 8,
      boxShadow: '0 6px 22px rgba(0,0,0,0.7), inset 0 0 0 1px rgba(212,170,90,0.1)',
      backdropFilter: 'blur(2px)',
      zIndex: 15, pointerEvents: 'none',
    }}>
      <div style={{
        textAlign: 'center', fontFamily: FONT_DISPLAY,
        fontSize: 12, letterSpacing: 4, color: COLOR.gold,
        marginBottom: 10, paddingBottom: 8,
        borderBottom: '1px solid rgba(212,170,90,0.2)',
      }}>
        ARCUS RANK
      </div>
      <ol style={{ listStyle: 'none', padding: 0, margin: 0, display: 'flex', flexDirection: 'column', gap: 4 }}>
        {displayed.map((e) => {
          const mine = e.nickname === myNickname
          return (
            <li key={`${e.rank}-${e.nickname}`} style={{
              display: 'grid', gridTemplateColumns: '22px 1fr auto', alignItems: 'center', gap: 8,
              padding: '6px 8px', borderRadius: 6,
              background: mine
                ? 'linear-gradient(90deg, rgba(212,170,90,0.22), rgba(138,36,24,0.16))'
                : 'rgba(60,30,12,0.4)',
              border: mine ? '1px solid rgba(212,170,90,0.55)' : '1px solid rgba(212,170,90,0.08)',
            }}>
              <span style={{
                fontFamily: FONT_NUMERIC, fontSize: 13, fontWeight: 700,
                color: e.rank === 1 ? COLOR.goldHi : e.rank === 2 ? '#e0d0a8' : e.rank === 3 ? '#c8956a' : '#a08868',
                textAlign: 'center',
              }}>{e.rank}</span>
              <span style={{
                fontFamily: FONT_DISPLAY, fontSize: 12,
                color: mine ? '#fff' : 'rgba(245,223,166,0.78)',
                whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis',
              }}>{e.nickname}</span>
              <span style={{
                fontFamily: FONT_NUMERIC, fontSize: 13, fontWeight: 700,
                color: mine ? COLOR.goldHi : COLOR.gold,
              }}>{e.score}</span>
            </li>
          )
        })}
      </ol>
    </aside>
  )
}

export type { LiveRankingEntry }
