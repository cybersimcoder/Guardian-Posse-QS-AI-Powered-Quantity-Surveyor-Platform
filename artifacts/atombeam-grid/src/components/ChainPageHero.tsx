/**
 * ChainPageHero — Shared hero banner for all Chains-menu pages.
 *
 * Animated PCM-squares grid background, chain-link decorative lines,
 * bright high-contrast text, and a consistent layout matching the
 * Guardian Posse platform design system.
 */
import { useState, useEffect } from "react";
import { motion, useReducedMotion, type Variants } from "framer-motion";

export type ChainAccent = "primary" | "cyan" | "violet" | "amber" | "emerald" | "blue" | "red";

export interface ChainPageHeroProps {
  title: string;
  accentWord?: string;
  subtitle: string;
  family?: string;
  gp?: string;
  pcm?: string;
  status?: string;
  statusColor?: "green" | "amber" | "blue" | "cyan" | "red";
  metrics?: Array<{ icon: React.ReactNode; label: string; sub?: string }>;
  tags?: string[];
  accent?: ChainAccent;
  children?: React.ReactNode;
}

const ACCENT_MAP: Record<ChainAccent, {
  text: string; glow: string; border: string; bg: string; hex: string; lineFade: string;
}> = {
  primary: { text: "text-primary",     glow: "rgba(0,178,120,0.22)",   border: "border-primary/40",     bg: "bg-primary/10",     hex: "#00B278", lineFade: "rgba(0,178,120,0.4)"   },
  cyan:    { text: "text-cyan-400",    glow: "rgba(0,229,255,0.22)",   border: "border-cyan-500/40",    bg: "bg-cyan-500/10",    hex: "#22D3EE", lineFade: "rgba(0,229,255,0.4)"   },
  violet:  { text: "text-violet-400", glow: "rgba(139,92,246,0.22)",  border: "border-violet-500/40",  bg: "bg-violet-500/10",  hex: "#A78BFA", lineFade: "rgba(139,92,246,0.4)"  },
  amber:   { text: "text-amber-400",  glow: "rgba(251,191,36,0.22)",  border: "border-amber-500/40",   bg: "bg-amber-500/10",   hex: "#FCD34D", lineFade: "rgba(251,191,36,0.4)"  },
  emerald: { text: "text-emerald-400",glow: "rgba(52,211,153,0.22)",  border: "border-emerald-500/40", bg: "bg-emerald-500/10", hex: "#34D399", lineFade: "rgba(52,211,153,0.4)"  },
  blue:    { text: "text-blue-400",   glow: "rgba(96,165,250,0.22)",  border: "border-blue-500/40",    bg: "bg-blue-500/10",    hex: "#60A5FA", lineFade: "rgba(96,165,250,0.4)"  },
  red:     { text: "text-red-400",    glow: "rgba(248,113,113,0.22)", border: "border-red-500/40",     bg: "bg-red-500/10",     hex: "#F87171", lineFade: "rgba(248,113,113,0.4)" },
};

const STATUS_CLS: Record<string, string> = {
  green: "text-emerald-400 border-emerald-500/40 bg-emerald-500/10",
  amber: "text-amber-400  border-amber-500/40  bg-amber-500/10",
  blue:  "text-blue-400   border-blue-500/40   bg-blue-500/10",
  cyan:  "text-cyan-400   border-cyan-500/40   bg-cyan-500/10",
  red:   "text-red-400    border-red-500/40    bg-red-500/10",
};

const PCM_COLORS = ["#00E5FF", "#8B5CF6", "#00B278", "#F59E0B", "#60A5FA", "#F87171", "#34D399"];
const COLS = 13;
const ROWS = 5;
const TOTAL = COLS * ROWS;

function seededPick(i: number) {
  return (i * 7 + 11) % PCM_COLORS.length;
}
function seededActive(i: number) {
  return (i * 13 + 5) % 5 === 0;
}

function PcmGrid({ reduced, accentHex }: { reduced: boolean; accentHex: string }) {
  const [cells, setCells] = useState<(number | null)[]>(() =>
    Array.from({ length: TOTAL }, (_, i) => seededActive(i) ? seededPick(i) : null)
  );

  useEffect(() => {
    if (reduced) return;
    const id = setInterval(() => {
      setCells(prev => prev.map((c, i) => {
        const rng = ((i * 1664525 + 1013904223) >>> 0) % 1000;
        if (c === null) return rng < 60 ? seededPick(i) : null;
        return rng < 80 ? null : c;
      }));
    }, 700);
    return () => clearInterval(id);
  }, [reduced]);

  return (
    <div
      className="absolute inset-y-0 right-0 pointer-events-none overflow-hidden"
      style={{ width: "42%", display: "grid", gridTemplateColumns: `repeat(${COLS}, 1fr)`, gridTemplateRows: `repeat(${ROWS}, 1fr)`, gap: 4, padding: "20px 16px" }}
    >
      {cells.map((colorIdx, i) => (
        colorIdx !== null ? (
          <motion.div
            key={i}
            className="rounded-sm"
            style={{
              background: PCM_COLORS[colorIdx],
              boxShadow: `0 0 10px ${PCM_COLORS[colorIdx]}90`,
            }}
            animate={{ opacity: [0.25, 0.75, 0.25], scale: [0.8, 1.0, 0.8] }}
            transition={{
              duration: 2.5 + (i % 6) * 0.35,
              repeat: Infinity,
              delay: (i % 9) * 0.12,
              ease: "easeInOut",
            }}
          />
        ) : (
          <div key={i} className="rounded-sm" style={{ background: "rgba(255,255,255,0.03)" }} />
        )
      ))}
    </div>
  );
}

function ChainLines({ accentHex, reduced }: { accentHex: string; reduced: boolean }) {
  if (reduced) return null;
  return (
    <>
      {[15, 45, 75].map((top, n) => (
        <motion.div
          key={n}
          className="absolute left-0 right-0 pointer-events-none"
          style={{ top: `${top}%`, height: 1, background: `linear-gradient(to right, transparent 0%, ${accentHex}30 35%, ${accentHex}14 65%, transparent 100%)` }}
          animate={{ opacity: [0, 0.6, 0] }}
          transition={{ duration: 5 + n * 1.8, repeat: Infinity, delay: n * 1.6, ease: "easeInOut" }}
        />
      ))}
      {[20, 55, 88].map((left, n) => (
        <motion.div
          key={`v${n}`}
          className="absolute top-0 bottom-0 pointer-events-none"
          style={{ left: `${left}%`, width: 1, background: `linear-gradient(to bottom, transparent 0%, ${accentHex}20 40%, ${accentHex}10 60%, transparent 100%)` }}
          animate={{ opacity: [0, 0.5, 0] }}
          transition={{ duration: 7 + n * 2, repeat: Infinity, delay: n * 2.2, ease: "easeInOut" }}
        />
      ))}
    </>
  );
}

const stagger: Variants = { hidden: {}, show: { transition: { staggerChildren: 0.08 } } };
const item: Variants = { hidden: { opacity: 0, y: 14 }, show: { opacity: 1, y: 0, transition: { duration: 0.45, ease: [0.22, 1, 0.36, 1] } } };

export function ChainPageHero({
  title,
  accentWord,
  subtitle,
  family,
  gp,
  pcm,
  status,
  statusColor = "green",
  metrics = [],
  tags = [],
  accent = "primary",
  children,
}: ChainPageHeroProps) {
  const reduced = useReducedMotion() ?? false;
  const c = ACCENT_MAP[accent];

  const renderTitle = () => {
    if (!accentWord) return <>{title}</>;
    const idx = title.indexOf(accentWord);
    if (idx === -1) return <>{title}</>;
    return (
      <>
        {title.slice(0, idx)}
        <span className={c.text}>{accentWord}</span>
        {title.slice(idx + accentWord.length)}
      </>
    );
  };

  return (
    <section className="relative overflow-hidden border-b border-border/40" style={{ background: "linear-gradient(135deg, rgba(3,9,18,0.97) 0%, rgba(6,16,30,0.95) 60%, rgba(3,9,18,0.97) 100%)" }}>
      {/* Radial glow behind title */}
      <div className="absolute inset-0 pointer-events-none" style={{ background: `radial-gradient(ellipse 65% 130% at 20% 50%, ${c.glow} 0%, transparent 65%)` }} />

      {/* PCM squares on the right */}
      <PcmGrid reduced={reduced} accentHex={c.hex} />

      {/* Chain lattice lines */}
      <ChainLines accentHex={c.hex} reduced={reduced} />

      {/* Bottom separator glow */}
      <div className="absolute bottom-0 left-0 right-0 h-px" style={{ background: `linear-gradient(to right, transparent, ${c.lineFade} 30%, ${c.lineFade} 70%, transparent)` }} />

      <motion.div
        className="relative z-10 container mx-auto px-6 max-w-5xl pt-16 pb-12"
        variants={stagger}
        initial="hidden"
        animate="show"
      >
        {/* Badge row */}
        <motion.div variants={item} className="flex flex-wrap items-center gap-2 mb-5">
          {family && (
            <span className={`inline-flex items-center gap-1.5 text-[13px] font-mono uppercase tracking-widest ${c.text} ${c.border} border ${c.bg} px-3 py-1 rounded-full`}>
              <span className="w-1.5 h-1.5 rounded-full bg-current opacity-80" />
              {family}
            </span>
          )}
          {gp && (
            <span className="text-[13px] font-mono text-foreground/60 border border-border/40 bg-white/3 px-2.5 py-1 rounded">{gp}</span>
          )}
          {pcm && (
            <span className="text-[13px] font-mono text-foreground/50 border border-border/30 bg-white/2 px-2.5 py-1 rounded">{pcm}</span>
          )}
          {status && (
            <span className={`ml-auto text-[13px] font-mono uppercase tracking-widest border px-2.5 py-1 rounded inline-flex items-center gap-1.5 ${STATUS_CLS[statusColor]}`}>
              <motion.span
                className="w-1.5 h-1.5 rounded-full bg-current"
                animate={{ opacity: [1, 0.3, 1] }}
                transition={{ duration: 1.8, repeat: Infinity }}
              />
              {status}
            </span>
          )}
        </motion.div>

        {/* H1 */}
        <motion.h1
          variants={item}
          className="text-4xl md:text-5xl lg:text-6xl font-bold text-white leading-[1.06] mb-4 tracking-tight"
          style={{ fontFamily: "'Cormorant Garamond', serif", letterSpacing: "-0.02em" }}
        >
          {renderTitle()}
        </motion.h1>

        {/* Subtitle — bright, not muted */}
        <motion.p
          variants={item}
          className="text-base md:text-lg text-foreground/90 leading-relaxed max-w-2xl mb-6"
        >
          {subtitle}
        </motion.p>

        {/* Metric pills */}
        {metrics.length > 0 && (
          <motion.div variants={item} className="flex flex-wrap gap-3 mb-5">
            {metrics.map(({ icon, label, sub }, i) => (
              <div key={i} className="flex items-center gap-2.5 border border-border/40 bg-white/3 rounded-lg px-4 py-2.5">
                <span className={c.text}>{icon}</span>
                <div>
                  <div className="text-sm font-semibold text-white">{label}</div>
                  {sub && <div className="text-[13px] text-foreground/50">{sub}</div>}
                </div>
              </div>
            ))}
          </motion.div>
        )}

        {/* Tag pills */}
        {tags.length > 0 && (
          <motion.div variants={item} className="flex flex-wrap gap-2">
            {tags.map(tag => (
              <span key={tag} className="text-[13px] font-mono text-foreground/60 border border-border/35 bg-white/2 rounded px-2.5 py-0.5">
                {tag}
              </span>
            ))}
          </motion.div>
        )}

        {/* Optional extra content (buttons, etc.) */}
        {children && (
          <motion.div variants={item} className="mt-5">
            {children}
          </motion.div>
        )}
      </motion.div>
    </section>
  );
}
