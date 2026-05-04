interface LiveRankingEntry {
  nickname: string
  score: number
  rank: number
}

interface LiveRankingProps {
  entries: LiveRankingEntry[] | null
  myNickname: string
}

/**
 * 좌측 사이드 패널 — 실시간 랭킹.
 * BE의 PLAGUE_APOTHECARY_RANKING_UPDATE 페이로드(participants)를 받아 표시.
 */
export function LiveRanking({ entries, myNickname }: LiveRankingProps) {
  if (!entries || entries.length === 0) return null

  return (
    <aside style={{
      position: 'absolute',
      left: 12, top: '50%',
      transform: 'translateY(-50%)',
      width: 180,
      padding: '14px 12px',
      background: 'linear-gradient(180deg, rgba(38,22,16,0.88), rgba(16,8,6,0.94))',
      border: '1px solid rgba(212,160,106,0.4)',
      borderRadius: 10,
      boxShadow: '0 6px 22px rgba(0,0,0,0.6), inset 0 0 0 1px rgba(212,160,106,0.1)',
      zIndex: 15,
      pointerEvents: 'none',
      fontFamily: "'Cinzel', Georgia, serif",
    }}>
      <div style={{
        textAlign: 'center',
        fontSize: 12, letterSpacing: 4,
        color: '#d4a06a',
        marginBottom: 10,
        paddingBottom: 8,
        borderBottom: '1px solid rgba(212,160,106,0.2)',
      }}>
        OFFICINA RANK
      </div>
      <ol style={{
        listStyle: 'none', padding: 0, margin: 0,
        display: 'flex', flexDirection: 'column', gap: 4,
      }}>
        {entries.map((e) => {
          const mine = e.nickname === myNickname
          return (
            <li key={`${e.rank}-${e.nickname}`} style={{
              display: 'grid',
              gridTemplateColumns: '22px 1fr auto',
              alignItems: 'center',
              gap: 8,
              padding: '6px 8px',
              borderRadius: 6,
              background: mine
                ? 'linear-gradient(90deg, rgba(212,160,106,0.22), rgba(138,24,24,0.16))'
                : 'rgba(38,22,14,0.4)',
              border: mine
                ? '1px solid rgba(212,160,106,0.55)'
                : '1px solid rgba(212,160,106,0.08)',
              fontFamily: 'Georgia, serif',
            }}>
              <span style={{
                fontSize: 13, fontWeight: 800,
                color: e.rank === 1 ? '#ffd060' : e.rank === 2 ? '#e0d0a8' : e.rank === 3 ? '#c8956a' : '#a08868',
                textAlign: 'center',
              }}>{e.rank}</span>
              <span style={{
                fontSize: 12,
                color: mine ? '#fff' : 'rgba(245,230,200,0.78)',
                whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis',
              }}>{e.nickname}</span>
              <span style={{
                fontSize: 12, fontWeight: 700,
                color: mine ? '#ffd060' : '#d4a06a',
                fontVariantNumeric: 'tabular-nums',
              }}>{e.score}</span>
            </li>
          )
        })}
      </ol>
    </aside>
  )
}

export type { LiveRankingEntry }
