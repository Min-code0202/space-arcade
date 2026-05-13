import { createContext, useContext } from 'react'
import { flushSync } from 'react-dom'
import { motion, useAnimation } from 'framer-motion'
import { useNavigate, type NavigateOptions } from 'react-router-dom'

interface WipeContextValue {
  // beforeNavigate: wipe close 완료 후 + navigate 전 호출되는 callback. userStore.clear() 같은
  // 사이드 이펙트를 navigate 전에 미리 트리거하면 RoomListPage 등이 토큰 변경 감지해
  // 자동 redirect 발화 → wipe 중 페이지 깜빡임 발생. 이 콜백으로 호출 시점 보장.
  triggerWipe: (to: string, options?: NavigateOptions, beforeNavigate?: () => void) => void
}

const WipeContext = createContext<WipeContextValue>({ triggerWipe: () => {} })
export const useWipeContext = () => useContext(WipeContext)
export function useWipeNavigate() {
  return useWipeContext().triggerWipe
}

export function WipeTransitionProvider({ children }: { children: React.ReactNode }) {
  const navigate = useNavigate()
  const controls = useAnimation()

  const triggerWipe = async (
    to: string,
    options?: NavigateOptions,
    beforeNavigate?: () => void,
  ) => {
    await controls.start({
      clipPath: 'circle(0% at 50% 50%)',
      transition: { duration: 0.6, ease: 'easeInOut' },
    })
    // close 완료 후 → 사이드 이펙트 (예: store clear) → navigate. 둘 다 children 가려진 상태에서.
    beforeNavigate?.()
    flushSync(() => navigate(to, options))
    controls.set({ clipPath: 'circle(0% at 50% 50%)' })
    await controls.start({
      clipPath: 'circle(150% at 50% 50%)',
      transition: { duration: 0.6, ease: 'easeInOut' },
    })
  }

  return (
    <WipeContext.Provider value={{ triggerWipe }}>
      {/* clipPath로 잘린 영역에 보이는 배경 — 흰색 wipe 효과 유지 (디자인 선택). */}
      <div style={{ position: 'relative', width: '100%', height: '100%' }}>
        <div
          aria-hidden
          style={{
            position: 'absolute',
            inset: 0,
            background: '#ffffff',
            pointerEvents: 'none',
          }}
        />
        <motion.div
          style={{ position: 'absolute', inset: 0, width: '100%', height: '100%' }}
          initial={{ clipPath: 'circle(150% at 50% 50%)' }}
          animate={controls}
        >
          {children}
        </motion.div>
      </div>
    </WipeContext.Provider>
  )
}
