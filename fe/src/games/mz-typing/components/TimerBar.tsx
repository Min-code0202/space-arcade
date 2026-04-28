import { motion } from "framer-motion";

interface TimerBarProps {
  current: number;
  max: number;
}

export function TimerBar({ current, max }: TimerBarProps) {
  const percentage = max > 0 ? (current / max) * 100 : 0;

  let color = "bg-primary";
  if (percentage < 30) {
    color = "bg-destructive";
  } else if (percentage < 60) {
    color = "bg-secondary";
  }

  return (
    <div className="w-full h-4 bg-muted rounded-full overflow-hidden">
      <motion.div
        className={`h-full ${color} transition-colors duration-300`}
        initial={{ width: "100%" }}
        animate={{ width: `${percentage}%` }}
        transition={{ duration: 0.1, ease: "linear" }}
      />
    </div>
  );
}
