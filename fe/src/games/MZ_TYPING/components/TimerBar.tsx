import { motion } from "framer-motion";

interface TimerBarProps {
  current: number;
  max: number;
}

const FILL_COLOR: Record<string, string> = {
  primary:     "hsl(262 83% 58%)",
  secondary:   "hsl(330 81% 60%)",
  destructive: "hsl(0 84% 60%)",
};

export function TimerBar({ current, max }: TimerBarProps) {
  const percentage = max > 0 ? (current / max) * 100 : 0;

  let fillColor = FILL_COLOR.primary;
  if (percentage < 30) {
    fillColor = FILL_COLOR.destructive;
  } else if (percentage < 60) {
    fillColor = FILL_COLOR.secondary;
  }

  return (
    <div
      className="w-full h-4 rounded-full overflow-hidden"
      style={{ backgroundColor: "hsl(240 10% 12%)" }}
    >
      <motion.div
        className="h-full"
        style={{ backgroundColor: fillColor }}
        initial={{ width: "100%" }}
        animate={{ width: `${percentage}%` }}
        transition={{ duration: 0.1, ease: "linear" }}
      />
    </div>
  );
}
