import { motion, AnimatePresence } from 'framer-motion'
import type { LiveRankingEntry } from './LiveRanking'

interface FinalRankingModalProps {
  open: boolean
  myNickname: string
  participants: LiveRankingEntry[] | null
  myScore: number
  onClose?: () => void
}

/**
 * 게임 종료 후 — 최종 랭킹 모달.
 * 프로덕션 모드에선 BE의 GAME_INTERMEDIATE_RANK가 GamePage 전환을 처리하므로
 * 보통 짧게 노출 후 사라짐. DEV 모드에선 닫기 버튼으로 재시작 흐름.
 */
export function FinalRankingModal({
  open, myNickname, participants, myScore, onClose,
}: FinalRankingModalProps) {
  const myRank = participants?.find((p) => p.nickname === myNickname)?.rank ?? null

  return (
    <AnimatePresence>
      {open && (
        <motion.div
          key="final-ranking"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          style={{
            position: 'absolute', inset: 0,
            background: 'rgba(8,4,4,0.92)',
            display: 'flex', alignItems: 'center', justifyContent: 'center',
            zIndex: 40,
          }}
        >
          <motion.div
            initial={{ scale: 0.85, y: 30, opacity: 0 }}
            animate={{ scale: 1, y: 0, opacity: 1 }}
            transition={{ type: 'spring', damping: 22, stiffness: 220 }}
            style={{
              display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 22,
              padding: '36px 44px',
              minWidth: 360, maxWidth: 460,
              background: 'radial-gradient(ellipse at top, rgba(60,30,20,0.55), rgba(8,4,4,0.95) 70%)',
              borderRadius: 12,
              border: '1px solid rgba(212,160,106,0.3)',
              boxShadow: '0 20px 60px rgba(0,0,0,0.7)',
            }}
          >
            <div style={{
              color: 'rgba(212,160,106,0.78)',
              letterSpacing: '0.4em', fontSize: 12, fontWeight: 700,
              textTransform: 'uppercase',
              fontFamily: "'Cinzel', Georgia, serif",
            }}>
              ◆ FINIS ◆
            </div>

            <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 6 }}>
              <div style={{
                fontSize: 56, fontWeight: 800,
                color: '#ffd060',
                lineHeight: 1,
                textShadow: '0 0 24px rgba(212,160,106,0.5)',
                fontFamily: "'Cinzel', Georgia, serif",
              }}>
                {myRank !== null ? `${myRank}위` : '—'}
              </div>
              <div style={{
                fontSize: 16, color: 'rgba(245,230,200,0.78)',
                fontFamily: 'Georgia, serif',
              }}>
                {myScore.toLocaleString()}건 조제
              </div>
            </div>

            {participants && participants.length > 0 && (
              <div style={{
                width: '100%',
                display: 'flex', flexDirection: 'column', gap: 5,
                maxHeight: 240, overflowY: 'auto',
              }}>
                {participants.map((p) => {
                  const mine = p.nickname === myNickname
                  return (
                    <div key={`${p.rank}-${p.nickname}`} style={{
                      display: 'grid',
                      gridTemplateColumns: '28px 1fr auto',
                      alignItems: 'center',
                      gap: 12,
                      padding: '8px 14px',
                      borderRadius: 6,
                      border: mine
                        ? '1px solid rgba(212,160,106,0.6)'
                        : '1px solid rgba(212,160,106,0.08)',
                      background: mine
                        ? 'linear-gradient(90deg, rgba(138,24,24,0.32), rgba(212,160,106,0.18))'
                        : 'rgba(0,0,0,0.4)',
                      color: mine ? '#fff' : 'rgba(245,230,200,0.7)',
                      fontFamily: 'Georgia, serif',
                    }}>
                      <span style={{
                        fontSize: 13, fontWeight: 800,
                        textAlign: 'center',
                      }}>
                        {p.rank === 1 ? '🥇' : p.rank === 2 ? '🥈' : p.rank === 3 ? '🥉' : `${p.rank}`}
                      </span>
                      <span style={{ fontSize: 13 }}>{p.nickname}</span>
                      <span style={{
                        fontSize: 13, fontWeight: 700,
                        fontVariantNumeric: 'tabular-nums',
                        color: mine ? '#ffd060' : '#d4a06a',
                      }}>
                        {p.score.toLocaleString()}
                      </span>
                    </div>
                  )
                })}
              </div>
            )}

            {onClose && (
              <button
                onClick={onClose}
                style={{
                  padding: '10px 28px', borderRadius: 6,
                  background: '#d4a06a', color: '#1a0e08', border: 'none',
                  fontWeight: 800, fontSize: 14, cursor: 'pointer',
                  fontFamily: "'Cinzel', Georgia, serif",
                  letterSpacing: 2,
                }}
              >
                CLOSE
              </button>
            )}
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  )
}
