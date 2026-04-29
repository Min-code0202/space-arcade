import { motion, AnimatePresence } from 'framer-motion'
import { useToastStore, type ToastLevel } from '../store/toastStore'

const COLORS: Record<ToastLevel, string> = {
  error: 'bg-red-500/90 border-red-400',
  info: 'bg-purple-500/90 border-purple-400',
  success: 'bg-green-500/90 border-green-400',
}

const ICONS: Record<ToastLevel, string> = {
  error: '⚠️',
  info: 'ℹ️',
  success: '✓',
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
            <span>{ICONS[t.level]}</span>
            <span>{t.message}</span>
            <button
              onClick={() => remove(t.id)}
              className="ml-2 text-white/70 hover:text-white transition text-base leading-none"
            >
              ✕
            </button>
          </motion.div>
        ))}
      </AnimatePresence>
    </div>
  )
}
