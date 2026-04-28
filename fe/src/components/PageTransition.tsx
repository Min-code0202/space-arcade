import { createContext, useContext } from 'react'
import { flushSync } from 'react-dom'
import { motion, useAnimation } from 'framer-motion'
import { useNavigate, type NavigateOptions } from 'react-router-dom'

interface WipeContextValue {
  triggerWipe: (to: string, options?: NavigateOptions) => void
}

const WipeContext = createContext<WipeContextValue>({ triggerWipe: () => {} })
export const useWipeContext = () => useContext(WipeContext)
export function useWipeNavigate() {
  return useWipeContext().triggerWipe
}

export function WipeTransitionProvider({ children }: { children: React.ReactNode }) {
  const navigate = useNavigate()
  const controls = useAnimation()

  const triggerWipe = async (to: string, options?: NavigateOptions) => {
    await controls.start({
      clipPath: 'circle(0% at 50% 50%)',
      transition: { duration: 0.6, ease: 'easeInOut' },
    })
    flushSync(() => navigate(to, options))
    controls.set({ clipPath: 'circle(0% at 50% 50%)' })
    await controls.start({
      clipPath: 'circle(150% at 50% 50%)',
      transition: { duration: 0.6, ease: 'easeInOut' },
    })
  }

  return (
    <WipeContext.Provider value={{ triggerWipe }}>
      <motion.div
        style={{ width: '100%', height: '100%' }}
        initial={{ clipPath: 'circle(150% at 50% 50%)' }}
        animate={controls}
      >
        {children}
      </motion.div>
    </WipeContext.Provider>
  )
}
