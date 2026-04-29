import { motion } from "framer-motion";

export default function DimensionLoader({
  eyebrow,
  label,
}: {
  eyebrow: string;
  label: string;
}) {
  return (
    <div className="absolute inset-0 flex flex-col items-center justify-center gap-8 pointer-events-none">
      {/* 3중 회전 링 */}
      <div className="relative w-28 h-28">
        <motion.div
          className="absolute inset-0 rounded-full border-2 border-transparent"
          style={{
            borderTopColor: "rgba(168,85,247,0.85)",
            borderRightColor: "rgba(168,85,247,0.4)",
            filter: "drop-shadow(0 0 12px rgba(168,85,247,0.6))",
          }}
          animate={{ rotate: 360 }}
          transition={{ duration: 2, repeat: Infinity, ease: "linear" }}
        />
        <motion.div
          className="absolute inset-3 rounded-full border-2 border-transparent"
          style={{
            borderTopColor: "rgba(103,232,249,0.85)",
            borderLeftColor: "rgba(103,232,249,0.4)",
            filter: "drop-shadow(0 0 10px rgba(103,232,249,0.55))",
          }}
          animate={{ rotate: -360 }}
          transition={{ duration: 1.4, repeat: Infinity, ease: "linear" }}
        />
        <motion.div
          className="absolute inset-10 rounded-full"
          style={{
            background:
              "radial-gradient(circle, rgba(216,180,254,0.9) 0%, rgba(168,85,247,0.45) 55%, transparent 80%)",
            filter: "blur(2px)",
          }}
          animate={{ scale: [1, 1.25, 1], opacity: [0.7, 1, 0.7] }}
          transition={{ duration: 1.8, repeat: Infinity, ease: "easeInOut" }}
        />
      </div>

      <div className="flex flex-col items-center gap-2">
        <p className="text-cyan-200/80 text-[0.7rem] tracking-[0.4em] font-medium uppercase">
          ▸ {eyebrow}
        </p>
        <p className="text-2xl font-extralight text-white tracking-wider [text-shadow:0_0_18px_rgba(168,85,247,0.45)]">
          {label}
          <motion.span
            className="inline-block ml-1"
            animate={{ opacity: [0.2, 1, 0.2] }}
            transition={{ duration: 1.2, repeat: Infinity, ease: "easeInOut" }}
          >
            ...
          </motion.span>
        </p>
      </div>
    </div>
  );
}
