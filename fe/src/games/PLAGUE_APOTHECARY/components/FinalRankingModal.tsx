import { motion, AnimatePresence } from 'framer-motion'
import type { LiveRankingEntry } from './LiveRanking'
import { FONT_DISPLAY, FONT_NUMERIC, COLOR, PANEL_BORDER } from '../tokens'

interface FinalRankingModalProps {
  open: boolean
  myNickname: string
  participants: LiveRankingEntry[] | null
  myScore: number
  onClose?: () => void
}

export function FinalRankingModal({
  open, myNickname, participants, myScore, onClose,
}: FinalRankingModalProps) {
  const myEntry = participants?.find((p) => p.nickname === myNickname) ?? null
  const myRank = myEntry?.rank ?? null
  // TOP 5 + 본인 (본인이 6등 이상이면 별도 row 추가) — LiveRanking과 통일.
  const meInTop5 = myRank !== null && myRank <= 5
  const displayed = !participants
    ? []
    : meInTop5 || !myEntry
      ? participants.slice(0, 5)
      : [...participants.slice(0, 5), myEntry]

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
              border: `1px solid ${PANEL_BORDER}`,
              boxShadow: '0 20px 60px rgba(0,0,0,0.7)',
            }}
          >
            <div style={{
              fontFamily: FONT_DISPLAY,
              color: 'rgba(212,160,106,0.78)',
              letterSpacing: '0.4em', fontSize: 12, fontWeight: 700,
              textTransform: 'uppercase',
            }}>
              ◆ FINIS ◆
            </div>

            <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 6 }}>
              <div style={{
                fontFamily: FONT_NUMERIC,
                fontSize: 56, fontWeight: 700,
                color: COLOR.amberHi,
                lineHeight: 1,
                textShadow: '0 0 24px rgba(212,160,106,0.5)',
              }}>
                {myRank !== null ? `${myRank}위` : '—'}
              </div>
              <div style={{
                fontFamily: FONT_DISPLAY,
                fontSize: 16, color: 'rgba(245,230,200,0.78)',
              }}>
                <span style={{ fontFamily: FONT_NUMERIC }}>{myScore.toLocaleString()}</span>건 조제
              </div>
            </div>

            {participants && participants.length > 0 && (
              <div style={{
                width: '100%',
                display: 'flex', flexDirection: 'column', gap: 5,
              }}>
                {displayed.map((p) => {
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
                    }}>
                      <span style={{
                        fontFamily: FONT_NUMERIC,
                        fontSize: 13, fontWeight: 700,
                        textAlign: 'center',
                      }}>
                        {p.rank === 1 ? '🥇' : p.rank === 2 ? '🥈' : p.rank === 3 ? '🥉' : `${p.rank}`}
                      </span>
                      <span style={{ fontFamily: FONT_DISPLAY, fontSize: 13 }}>{p.nickname}</span>
                      <span style={{
                        fontFamily: FONT_NUMERIC,
                        fontSize: 13, fontWeight: 700,
                        color: mine ? COLOR.amberHi : COLOR.amber,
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
                  background: COLOR.amber, color: COLOR.shadow, border: 'none',
                  fontWeight: 800, fontSize: 14, cursor: 'pointer',
                  fontFamily: FONT_DISPLAY,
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
