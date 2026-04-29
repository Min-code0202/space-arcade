import { motion } from "framer-motion";

interface TimerBarProps {
  current: number;
  max: number;
  /** 0~1: 킥에 맞춰 외곽 링이 밝아짐 */
  beatGlow?: number;
}

const FILL_COLOR: Record<string, string> = {
  primary: "hsl(262 83% 58%)",
  secondary: "hsl(330 81% 60%)",
  destructive: "hsl(0 84% 60%)",
};

export function TimerBar({ current, max, beatGlow = 0 }: TimerBarProps) {
  const percentage = max > 0 ? (current / max) * 100 : 0;

  let fillKey: keyof typeof FILL_COLOR = "primary";
  if (percentage < 30) {
    fillKey = "destructive";
  } else if (percentage < 60) {
    fillKey = "secondary";
  }
  const fillColor = FILL_COLOR[fillKey];

  return (
    <div
      className="w-full rounded-full overflow-hidden p-[2px] transition-shadow duration-75"
      style={{
        backgroundColor: "hsl(240 10% 12%)",
        boxShadow: `0 0 ${8 + beatGlow * 24}px hsl(262 83% 58% / ${0.15 + beatGlow * 0.35})`,
      }}
    >
      <motion.div
        className="h-4 rounded-full overflow-hidden"
        style={{ backgroundColor: "hsl(240 10% 10%)" }}
      >
        <motion.div
          className="h-full rounded-full"
          style={{ backgroundColor: fillColor }}
          initial={{ width: "100%" }}
          animate={{ width: `${percentage}%` }}
          transition={{ duration: 0.1, ease: "linear" }}
        />
      </motion.div>
    </div>
  );
}
