import { motion, useReducedMotion } from "framer-motion";

interface AmbientStageProps {
  intensity?: "subtle" | "normal" | "hero";
  className?: string;
}

const PRESETS = {
  subtle: { teal: 0.06, gold: 0.05, sky: 0.035 },
  normal: { teal: 0.09, gold: 0.07, sky: 0.05 },
  hero:   { teal: 0.10, gold: 0.10, sky: 0.06 },
} as const;

export function AmbientStage({ intensity = "normal", className = "" }: AmbientStageProps) {
  const reduce = useReducedMotion();
  const a = PRESETS[intensity];

  return (
    // isolate: isolate creates a stacking context so the blurred orbs don't
    // interact with the scroll compositing layer. Each motion.div gets
    // will-change:transform so the browser promotes them to their own GPU
    // layers — avoiding page-level repaints on every animation frame.
    <div
      aria-hidden
      className={`absolute inset-0 overflow-hidden pointer-events-none -z-10 isolate ${className}`}
    >
      <motion.div
        className="absolute top-[-180px] left-1/2 w-[820px] h-[620px] rounded-full blur-3xl"
        style={{ background: `rgba(0,229,255,${a.teal})`, translateX: "-50%", willChange: "transform, opacity" }}
        animate={reduce ? undefined : { y: [0, 24, 0], opacity: [0.55, 0.85, 0.55] }}
        transition={reduce ? undefined : { duration: 11, repeat: Infinity, ease: "easeInOut" }}
      />
      <motion.div
        className="absolute bottom-[-200px] right-[10%] w-[520px] h-[380px] rounded-full blur-3xl"
        style={{ background: `rgba(242,169,0,${a.gold})`, willChange: "transform, opacity" }}
        animate={reduce ? undefined : { y: [0, -18, 0], opacity: [0.4, 0.7, 0.4] }}
        transition={reduce ? undefined : { duration: 13, repeat: Infinity, ease: "easeInOut" }}
      />
      <motion.div
        className="absolute top-[28%] left-[6%] w-[320px] h-[260px] rounded-full blur-3xl"
        style={{ background: `rgba(10,166,241,${a.sky})`, willChange: "transform, opacity" }}
        animate={reduce ? undefined : { y: [0, 16, 0], opacity: [0.35, 0.6, 0.35] }}
        transition={reduce ? undefined : { duration: 9, repeat: Infinity, ease: "easeInOut" }}
      />
    </div>
  );
}
