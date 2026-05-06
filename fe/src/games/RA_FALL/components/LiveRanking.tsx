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
  return (
    <aside style={{
      position: 'absolute', left: 12, top: '50%', transform: 'translateY(-50%)',
      width: 180, padding: '14px 12px',
      background: 'linear-gradient(180deg, rgba(48,28,10,0.88), rgba(20,10,4,0.94))',
      border: `1px solid ${PANEL_BORDER}`,
      borderRadius: 10,
      boxShadow: '0 6px 22px rgba(0,0,0,0.6), inset 0 0 0 1px rgba(212,170,90,0.1)',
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
        {entries.slice(0, 10).map((e) => {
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
