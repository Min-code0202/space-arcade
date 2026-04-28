import { motion, AnimatePresence } from "framer-motion";

interface ComboIndicatorProps {
  combo: number;
}

export function ComboIndicator({ combo }: ComboIndicatorProps) {
  if (combo < 2) return <div className="w-32" />;

  return (
    <AnimatePresence mode="wait">
      <motion.div
        key={combo}
        initial={{ scale: 0.5, opacity: 0 }}
        animate={{ scale: [1.2, 1], opacity: 1 }}
        exit={{ scale: 0.5, opacity: 0 }}
        className="w-32 text-right"
      >
        <span className="inline-block bg-secondary/20 text-secondary border border-secondary px-4 py-2 rounded-full font-bold shadow-[0_0_15px_rgba(236,72,153,0.4)]">
          🔥 {combo}콤보!
        </span>
      </motion.div>
    </AnimatePresence>
  );
}
