import { useEffect, useState } from "react";
import { motion, useReducedMotion } from "framer-motion";
import { ShieldCheck } from "lucide-react";

// ── Scrolling PCM receipt chain — law edition ─────────────────────────────────
const PCM_RECEIPTS = [
  { step: "MIA",  label: "Model Integrity Assertion",    hash: "a3f9…c821", ms: 12  },
  { step: "IAR",  label: "Input Attestation Receipt",    hash: "b12e…49d3", ms: 18  },
  { step: "ACL",  label: "Authority Corpus Link",        hash: "c08a…f17b", ms: 31  },
  { step: "RDP",  label: "Re-Derivation Proof",         hash: "d55f…0ae2", ms: 44  },
  { step: "CVR",  label: "Citation Verification Receipt",hash: "e71c…3bc9", ms: 57  },
  { step: "SCA",  label: "SOC II Control Attestation",   hash: "f3a0…d442", ms: 62  },
  { step: "FAM",  label: "FAM-AG Governance Receipt",    hash: "09b7…a110", ms: 71  },
];

function ReceiptTicker() {
  const reduce = useReducedMotion();
  const [tick, setTick] = useState(0);
  useEffect(() => {
    if (reduce) return;
    const id = setInterval(() => setTick(t => t + 1), 1500);
    return () => clearInterval(id);
  }, [reduce]);
  const rows = [
    ...PCM_RECEIPTS.slice(tick % PCM_RECEIPTS.length),
    ...PCM_RECEIPTS.slice(0, tick % PCM_RECEIPTS.length),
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
            <span className="text-muted-foreground/40">{r.hash}</span>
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
          backgroundImage: "linear-gradient(90deg, transparent 0%, rgba(0,229,255,0.25) 50%, transparent 100%)",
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
              PCM receipt chain · live
            </div>
          </div>

          {/* Divider */}
          <div className="h-3 w-px bg-border/60 shrink-0" />

          {/* Scrolling ticker */}
          <div className="flex-1 min-w-0 overflow-hidden">
            <ReceiptTicker />
          </div>

          {/* GP badge */}
          <div className="shrink-0 hidden md:flex items-center gap-1.5 text-[9px] font-mono text-muted-foreground/50 uppercase tracking-widest">
            Guardian Posse™ · FAM-AG
          </div>
        </div>
      </div>
    </section>
  );
}
