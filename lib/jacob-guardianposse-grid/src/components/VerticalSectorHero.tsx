/**
 * VerticalSectorHero — VeriGate-style vibrant hero banner for vertical sector pages.
 * Injects a full-width display header above the spec-doc card on flat doc-format pages.
 * Uses framer-motion for staggered reveal; respects useReducedMotion.
 * Includes animated PCM squares background grid.
 */
import { useState, useEffect } from "react";
import { motion, useReducedMotion, type Variants } from "framer-motion";

export type HeroAccent = "cyan" | "violet" | "amber" | "emerald" | "blue" | "red";

export interface VerticalSectorHeroProps {
  title: string;
  accentWord?: string;
  subtitle: string;
  sector: string;
  gp: string;
  pcm?: string;
  status?: string;
  accent?: HeroAccent;
  tags?: string[];
}

const ACCENT_COLORS: Record<HeroAccent, { text: string; glow: string; border: string; bg: string }> = {
  cyan:    { text: "text-cyan-400",    glow: "rgba(0,229,255,0.18)",    border: "border-cyan-500/40",    bg: "bg-cyan-500/8"    },
  violet:  { text: "text-violet-400",  glow: "rgba(139,92,246,0.18)",   border: "border-violet-500/40",  bg: "bg-violet-500/8"  },
  amber:   { text: "text-amber-400",   glow: "rgba(251,191,36,0.18)",   border: "border-amber-500/40",   bg: "bg-amber-500/8"   },
  emerald: { text: "text-emerald-400", glow: "rgba(52,211,153,0.18)",   border: "border-emerald-500/40", bg: "bg-emerald-500/8" },
  blue:    { text: "text-blue-400",    glow: "rgba(96,165,250,0.18)",   border: "border-blue-500/40",    bg: "bg-blue-500/8"    },
  red:     { text: "text-red-400",     glow: "rgba(248,113,113,0.18)",  border: "border-red-500/40",     bg: "bg-red-500/8"     },
};

const PCM_HEX = ["#00E5FF", "#8B5CF6", "#00B278", "#F59E0B", "#60A5FA", "#F87171", "#34D399"];
const VSH_COLS = 11;
const VSH_ROWS = 4;
const VSH_TOTAL = VSH_COLS * VSH_ROWS;

function VshPcmGrid({ reduced, glowColor }: { reduced: boolean; glowColor: string }) {
  const [cells, setCells] = useState<(number | null)[]>(() =>
    Array.from({ length: VSH_TOTAL }, (_, i) => ((i * 13 + 5) % 5 === 0 ? (i * 7 + 3) % PCM_HEX.length : null))
  );

  useEffect(() => {
    if (reduced) return;
    const id = setInterval(() => {
      setCells(prev => prev.map((c, i) => {
        const rng = ((i * 1664525 + 1013904223) >>> 0) % 1000;
        if (c === null) return rng < 55 ? (i * 7 + 3) % PCM_HEX.length : null;
        return rng < 75 ? null : c;
      }));
    }, 750);
    return () => clearInterval(id);
  }, [reduced]);

  return (
    <div
      className="absolute inset-y-0 right-0 pointer-events-none overflow-hidden"
      style={{
        width: "38%",
        display: "grid",
        gridTemplateColumns: `repeat(${VSH_COLS}, 1fr)`,
        gridTemplateRows: `repeat(${VSH_ROWS}, 1fr)`,
        gap: 4,
        padding: "18px 14px",
        opacity: 0.22,
      }}
    >
      {cells.map((colorIdx, i) =>
        colorIdx !== null ? (
          <motion.div
            key={i}
            className="rounded-sm"
            style={{
              background: PCM_HEX[colorIdx],
              boxShadow: `0 0 8px ${PCM_HEX[colorIdx]}90`,
            }}
            animate={{ opacity: [0.2, 0.75, 0.2], scale: [0.78, 1.02, 0.78] }}
            transition={{
              duration: 2.4 + (i % 6) * 0.3,
              repeat: Infinity,
              delay: (i % 8) * 0.11,
              ease: "easeInOut",
            }}
          />
        ) : (
          <div key={i} className="rounded-sm" style={{ background: "rgba(255,255,255,0.025)" }} />
        )
      )}
    </div>
  );
}

export function VerticalSectorHero({
  title,
  accentWord,
  subtitle,
  sector,
  gp,
  pcm,
  status = "PREPARING FOR FILING",
  accent = "cyan",
  tags = [],
}: VerticalSectorHeroProps) {
  const reduced = useReducedMotion() ?? false;
  const c = ACCENT_COLORS[accent];

  const container: Variants = {
    hidden: {},
    show: { transition: { staggerChildren: reduced ? 0 : 0.09 } },
  };
  const item: Variants = {
    hidden: { opacity: 0, y: reduced ? 0 : 18 },
    show:   { opacity: 1, y: 0, transition: { duration: 0.52, ease: [0.22, 1, 0.36, 1] } },
  };

  const renderTitle = () => {
    if (!accentWord) {
      return (
        <span className="font-serif" style={{ fontFamily: "'Cormorant Garamond', serif", letterSpacing: "-0.02em" }}>
          {title}
        </span>
      );
    }
    const idx = title.indexOf(accentWord);
    if (idx === -1) return <span className="font-serif">{title}</span>;
    return (
      <span style={{ fontFamily: "'Cormorant Garamond', serif", letterSpacing: "-0.02em" }}>
        {title.slice(0, idx)}
        <span className={c.text}>{accentWord}</span>
        {title.slice(idx + accentWord.length)}
      </span>
    );
  };

  return (
    <section
      className="relative w-full overflow-hidden"
      style={{
        background: "linear-gradient(to bottom, rgba(3,13,23,0.96) 0%, transparent 100%)",
        paddingTop: "3.5rem",
        paddingBottom: "3rem",
      }}
    >
      {/* Radial glow behind the title */}
      <div
        className="absolute inset-0 pointer-events-none"
        style={{
          background: `radial-gradient(ellipse 70% 120% at 30% 50%, ${c.glow} 0%, transparent 65%)`,
        }}
      />

      {/* PCM squares grid */}
      <VshPcmGrid reduced={reduced} glowColor={c.glow} />

      {/* Animated pulse rings */}
      {!reduced && [0, 1, 2].map((n) => (
        <motion.div
          key={n}
          className={`absolute rounded-full border ${c.border} pointer-events-none`}
          style={{ top: "50%", left: "50%", translateX: "-50%", translateY: "-50%" }}
          animate={{
            width: ["20px", "900px"],
            height: ["20px", "900px"],
            opacity: [0.28, 0],
          }}
          transition={{ duration: 6, repeat: Infinity, delay: n * 2, ease: "linear" }}
        />
      ))}

      <motion.div
        className="container mx-auto px-6 max-w-4xl relative z-10"
        variants={container}
        initial="hidden"
        animate="show"
      >
        {/* Top badge row */}
        <motion.div variants={item} className="flex flex-wrap items-center gap-2 mb-5">
          <span className={`inline-flex items-center gap-1.5 border ${c.border} ${c.bg} rounded-full px-3 py-1 text-[13px] font-mono uppercase tracking-widest ${c.text}`}>
            <span className="w-1.5 h-1.5 rounded-full bg-current opacity-80 inline-block" />
            {sector}
          </span>
          <span className="text-[13px] font-mono text-muted-foreground/70 tracking-widest">{gp}</span>
          {pcm && <span className="text-[13px] font-mono text-muted-foreground/50 tracking-widest">{pcm}</span>}
          <span className="ml-auto text-[13px] font-mono text-amber-400/80 tracking-widest uppercase">{status}</span>
        </motion.div>

        {/* Main heading */}
        <motion.div
          variants={item}
          className="text-4xl sm:text-5xl font-bold text-white leading-[1.07] mb-4"
        >
          {renderTitle()}
        </motion.div>

        {/* Subtitle */}
        <motion.p
          variants={item}
          className="text-base text-muted-foreground font-serif italic leading-relaxed max-w-2xl mb-5"
        >
          {subtitle}
        </motion.p>

        {/* Regulatory tags */}
        {tags.length > 0 && (
          <motion.div variants={item} className="flex flex-wrap gap-2">
            {tags.map((tag) => (
              <span
                key={tag}
                className="text-[13px] font-mono text-muted-foreground/60 border border-border/40 rounded px-2.5 py-0.5"
              >
                {tag}
              </span>
            ))}
          </motion.div>
        )}
      </motion.div>

      {/* Bottom separator line with glow */}
      <div
        className="absolute bottom-0 left-0 right-0 h-px"
        style={{
          background: `linear-gradient(to right, transparent, ${c.glow.replace("0.18", "0.5")} 40%, ${c.glow.replace("0.18", "0.5")} 60%, transparent)`,
        }}
      />
    </section>
  );
}
