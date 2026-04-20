import { motion, AnimatePresence } from 'framer-motion'
import { useLocation } from 'react-router-dom'
import { useMemo } from 'react'

const STREAK_COUNT = 12

function ShootingStreaks() {
  const streaks = useMemo(() =>
    Array.from({ length: STREAK_COUNT }, (_, i) => ({
      id: i,
      top: Math.random() * 100,
      delay: Math.random() * 0.3,
      length: Math.random() * 120 + 80,
      opacity: Math.random() * 0.5 + 0.5,
    })), [])

  return (
    <div className="absolute inset-0 overflow-hidden pointer-events-none">
      {streaks.map((s) => (
        <motion.div
          key={s.id}
          className="absolute h-[2px] bg-white"
          style={{ top: `${s.top}%`, width: s.length, opacity: 0 }}
          animate={{ x: ['−100%', '120vw'], opacity: [0, s.opacity, 0] }}
          transition={{ duration: 0.5, delay: s.delay, ease: 'easeIn' }}
        />
      ))}
    </div>
  )
}

const variants = {
  initial: { opacity: 0 },
  animate: { opacity: 1, transition: { duration: 0.3 } },
  exit:    { opacity: 0, transition: { duration: 0.25 } },
}

export default function PageTransition({ children }: { children: React.ReactNode }) {
  const location = useLocation()

  return (
    <AnimatePresence mode="wait">
      <motion.div
        key={location.pathname}
        className="relative w-full h-full"
        variants={variants}
        initial="initial"
        animate="animate"
        exit="exit"
      >
        <ShootingStreaks />
        {children}
      </motion.div>
    </AnimatePresence>
  )
}
