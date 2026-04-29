import { motion, AnimatePresence } from 'framer-motion'
import { useToastStore, type ToastLevel } from '../store/toastStore'

const COLORS: Record<ToastLevel, string> = {
  error: 'bg-red-500/90 border-red-400',
  info: 'bg-purple-500/90 border-purple-400',
  success: 'bg-green-500/90 border-green-400',
}

export default function Toast() {
  const toasts = useToastStore((s) => s.toasts)
  const remove = useToastStore((s) => s.remove)

  return (
    <div className="fixed top-6 left-1/2 -translate-x-1/2 z-50 flex flex-col gap-2 pointer-events-none">
      <AnimatePresence>
        {toasts.map((t) => (
          <motion.div
            key={t.id}
            initial={{ opacity: 0, y: -20 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -20 }}
            transition={{ duration: 0.3 }}
            className={`flex items-center gap-3 px-5 py-3 rounded-2xl backdrop-blur-sm border shadow-lg text-white text-sm font-semibold pointer-events-auto ${COLORS[t.level]}`}
          >
            <span>{t.message}</span>
            {t.level !== 'info' && (
              <button
                onClick={() => remove(t.id)}
                aria-label="닫기"
                className="ml-2 inline-flex h-5 w-5 items-center justify-center rounded-full text-white/70 hover:text-white hover:bg-white/15 transition text-xs leading-none"
              >
                ✕
              </button>
            )}
          </motion.div>
        ))}
      </AnimatePresence>
    </div>
  )
}
