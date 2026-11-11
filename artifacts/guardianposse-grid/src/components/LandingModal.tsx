/**
 * LandingModal — Branded spring-physics full-detail modal for landing pages.
 *
 * Drop-in overlay triggered by any click. Renders a large, dark-glassed panel
 * with a glowing accent border, backdrop blur, and escape/outside-click dismiss.
 *
 * Usage:
 *   const [open, setOpen] = useState(false);
 *   <button onClick={() => setOpen(true)}>Open</button>
 *   <LandingModal open={open} onClose={() => setOpen(false)}
 *     title="Feature Name" badge="FAM-DL · GP-#528" accent="cyan">
 *     <p>Detail content…</p>
 *   </LandingModal>
 */
import { useEffect, useRef, type ReactNode } from "react";
import { X } from "lucide-react";

type Accent = "cyan" | "violet" | "amber" | "rose" | "volt";

const ACCENT_CLASSES: Record<Accent, { border: string; glow: string; badge: string; dot: string }> = {
  cyan:   { border: "border-cyan-500/50",   glow: "shadow-[0_0_60px_rgba(34,211,238,0.18)]",  badge: "bg-cyan-500/15 text-cyan-300 border-cyan-500/30",   dot: "bg-cyan-400" },
  violet: { border: "border-violet-500/50", glow: "shadow-[0_0_60px_rgba(167,139,250,0.18)]", badge: "bg-violet-500/15 text-violet-300 border-violet-500/30", dot: "bg-violet-400" },
  amber:  { border: "border-amber-500/50",  glow: "shadow-[0_0_60px_rgba(245,158,11,0.18)]",  badge: "bg-amber-500/15 text-amber-300 border-amber-500/30",  dot: "bg-amber-400" },
  rose:   { border: "border-rose-500/50",   glow: "shadow-[0_0_60px_rgba(244,63,94,0.18)]",   badge: "bg-rose-500/15 text-rose-300 border-rose-500/30",    dot: "bg-rose-400" },
  volt:   { border: "border-[#d4ff00]/40",  glow: "shadow-[0_0_60px_rgba(212,255,0,0.14)]",   badge: "bg-[#d4ff00]/10 text-[#d4ff00] border-[#d4ff00]/30", dot: "bg-[#d4ff00]" },
};

interface LandingModalProps {
  open: boolean;
  onClose: () => void;
  title: string;
  /** Small label shown above the title (e.g. patent ref). */
  badge?: string;
  accent?: Accent;
  children?: ReactNode;
  subtitle?: string;
  items?: { label: string; desc?: string }[];
}

export function LandingModal({
  open,
  onClose,
  title,
  badge,
  accent = "cyan",
  children,
}: LandingModalProps) {
  const panelRef = useRef<HTMLDivElement>(null);
  const ac = ACCENT_CLASSES[accent];

  useEffect(() => {
    if (!open) return;
    function onKey(e: KeyboardEvent) { if (e.key === "Escape") onClose(); }
    document.addEventListener("keydown", onKey);
    document.body.style.overflow = "hidden";
    return () => {
      document.removeEventListener("keydown", onKey);
      document.body.style.overflow = "";
    };
  }, [open, onClose]);

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4"
      style={{ background: "rgba(4,10,22,0.82)", backdropFilter: "blur(12px)" }}
      onClick={(e) => { if (!panelRef.current?.contains(e.target as Node)) onClose(); }}
    >
      <div
        ref={panelRef}
        className={`relative w-full max-w-2xl max-h-[90vh] overflow-y-auto rounded-xl border ${ac.border} ${ac.glow} bg-[#06111f] animate-in`}
        style={{
          animation: "ldm-in 0.32s cubic-bezier(.22,1,.36,1) both",
        }}
      >
        <style>{`
          @keyframes ldm-in {
            from { opacity: 0; transform: scale(0.94) translateY(16px); }
            to   { opacity: 1; transform: scale(1)    translateY(0); }
          }
        `}</style>

        {/* Header */}
        <div className={`flex items-start justify-between gap-4 p-6 border-b border-border/40`}>
          <div className="flex-1 min-w-0">
            {badge && (
              <span className={`inline-flex items-center gap-1.5 px-2 py-0.5 rounded text-[13px] font-mono font-bold uppercase tracking-widest border mb-3 ${ac.badge}`}>
                <span className={`h-1.5 w-1.5 rounded-full ${ac.dot}`} />
                {badge}
              </span>
            )}
            <h2 className="text-xl font-bold text-foreground leading-tight">{title}</h2>
          </div>
          <button
            onClick={onClose}
            className="shrink-0 mt-0.5 p-1.5 rounded hover:bg-muted/30 transition-colors text-muted-foreground hover:text-foreground"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Body */}
        <div className="p-6 space-y-4 text-sm text-muted-foreground leading-relaxed">
          {children}
        </div>
      </div>
    </div>
  );
}
