import { createContext, useContext } from 'react'
import { motion, useAnimation } from 'framer-motion'
import { useNavigate } from 'react-router-dom'

interface WipeContextValue {
  triggerWipe: (to: string) => void
}

const WipeContext = createContext<WipeContextValue>({ triggerWipe: () => {} })
export const useWipeContext = () => useContext(WipeContext)
export function useWipeNavigate() {
  return useWipeContext().triggerWipe
}

export function WipeTransitionProvider({ children }: { children: React.ReactNode }) {
  const navigate = useNavigate()
  const controls = useAnimation()

  const triggerWipe = async (to: string) => {
    await controls.start({
      clipPath: 'circle(0% at 50% 50%)',
      transition: { duration: 0.6, ease: 'easeInOut' },
    })
    navigate(to)
    await controls.start({
      clipPath: 'circle(150% at 50% 50%)',
      transition: { duration: 0.6, ease: 'easeInOut' },
    })
  }

  return (
    <WipeContext.Provider value={{ triggerWipe }}>
      <div style={{ width: '100%', height: '100%', background: '#06000f' }}>
        <motion.div
          style={{ width: '100%', height: '100%' }}
          initial={{ clipPath: 'circle(150% at 50% 50%)' }}
          animate={controls}
        >
          {children}
        </motion.div>
      </div>
    </WipeContext.Provider>
  )
}
