import { useEffect, useState } from "react";
import { motion, useReducedMotion } from "framer-motion";
import { ShieldCheck } from "lucide-react";

// ── Chain-of-custody steps, in attorney-readable language ─────────────────────
const CHAIN_STEPS = [
  { step: "RECV", label: "Question received & fingerprinted",     ms: 4   },
  { step: "SRC",  label: "Sources pulled from corpus",            ms: 18  },
  { step: "CITE", label: "Every citation independently checked",  ms: 44  },
  { step: "LAW",  label: "No bad or overruled law found",         ms: 57  },
  { step: "ADV",  label: "Opposing argument tested",              ms: 71  },
  { step: "CONF", label: "Confidence score calculated",           ms: 83  },
  { step: "SEAL", label: "Audit record sealed — cannot be altered", ms: 91 },
];

function ChainTicker() {
  const reduce = useReducedMotion();
  const [tick, setTick] = useState(0);
  useEffect(() => {
    if (reduce) return;
    const id = setInterval(() => setTick(t => t + 1), 1600);
    return () => clearInterval(id);
  }, [reduce]);
  const rows = [
    ...CHAIN_STEPS.slice(tick % CHAIN_STEPS.length),
    ...CHAIN_STEPS.slice(0, tick % CHAIN_STEPS.length),
  ];
  return (
    <div className="overflow-hidden h-[22px] relative">
      <motion.div
        key={tick}
        initial={{ y: 22, opacity: 0 }}
        animate={{ y: 0, opacity: 1 }}
        transition={{ duration: 0.4, ease: "easeOut" }}
        className="flex items-center gap-4 font-mono text-[10.5px] whitespace-nowrap"
      >
        {rows.slice(0, 5).map((r, i) => (
          <span key={`${tick}-${i}`} className="flex items-center gap-1.5" style={{ opacity: 1 - i * 0.18 }}>
            <span className="text-primary font-bold">{r.step}</span>
            <span className="text-muted-foreground/80">{r.label}</span>
            <span className="text-primary/60">+{r.ms}ms</span>
            <span className="text-muted-foreground/30 select-none">·</span>
          </span>
        ))}
      </motion.div>
    </div>
  );
}

export default function PcmChainStrip() {
  const reduce = useReducedMotion();
  return (
    <section className="relative border-y border-primary/20 bg-gradient-to-r from-background via-card/50 to-background py-5 px-6 overflow-hidden">
      {/* Animated sweep glow */}
      <motion.div
        aria-hidden="true"
        className="absolute inset-0 opacity-20 pointer-events-none"
        animate={reduce ? undefined : { backgroundPosition: ["0% 50%", "100% 50%", "0% 50%"] }}
        transition={reduce ? undefined : { duration: 20, repeat: Infinity, ease: "linear" }}
        style={{
          backgroundImage: "linear-gradient(90deg, transparent 0%, hsl(var(--legal-green) / .25) 50%, transparent 100%)",
          backgroundSize: "200% 100%",
        }}
      />

      <div className="max-w-7xl mx-auto relative z-10">
        <div className="flex items-center gap-4">
          {/* Label */}
          <div className="flex items-center gap-2 shrink-0">
            <motion.span
              className="inline-block w-1.5 h-1.5 rounded-full bg-primary"
              animate={reduce ? undefined : { opacity: [1, 0.3, 1] }}
              transition={reduce ? undefined : { duration: 0.9, repeat: Infinity }}
            />
            <div className="flex items-center gap-1.5 text-[10px] font-mono uppercase tracking-[0.2em] text-primary/80">
              <ShieldCheck className="w-3 h-3" />
              Chain of custody · per run
            </div>
          </div>

          {/* Divider */}
          <div className="h-3 w-px bg-border/60 shrink-0" />

          {/* Scrolling ticker */}
          <div className="flex-1 min-w-0 overflow-hidden">
            <ChainTicker />
          </div>

          {/* Badge */}
          <div className="shrink-0 hidden md:flex items-center gap-1.5 text-[9px] font-mono text-muted-foreground/50 uppercase tracking-widest">
            Guardian Posse™ · Sealed audit record
          </div>
        </div>
      </div>
    </section>
  );
}
