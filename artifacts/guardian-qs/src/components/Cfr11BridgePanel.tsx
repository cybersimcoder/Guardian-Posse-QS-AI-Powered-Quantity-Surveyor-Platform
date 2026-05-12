// ─────────────────────────────────────────────────────────────────────────────
// Guardian QS — 21 CFR Part 11 Inspection Readiness panel.
//
// Cross-app bridge consumer for kojie_bridge_cfr_part11. Renders a compliance
// dashboard banner whenever the Kojie · 21 CFR Part 11 Assessor concludes the
// system is *not* Inspection-Ready (verdict is "Material Gaps" or
// "Significant Risk"). A clean run is informational only and produces no
// banner — the operational-interest predicate is centralised in
// `lib/bridgeFilters.ts::isPart11NotInspectionReady`.
//
// Schema and physical/regulatory invariant validation lives in
// `lib/bridgeReaders.ts::readCfrPart11Bridge`. This panel is presentation-
// only: no setState writes back to localStorage, no implicit thresholds.
// ─────────────────────────────────────────────────────────────────────────────

import { useEffect, useState } from "react";
import { ClipboardCheck, ExternalLink, X, AlertTriangle, ShieldCheck } from "lucide-react";
import { readCfrPart11Bridge, type CfrPart11Bridge } from "@/lib/bridgeReaders";
import { isPart11NotInspectionReady } from "@/lib/bridgeFilters";

export default function Cfr11BridgePanel() {
  const read = (): CfrPart11Bridge | null => {
    const d = readCfrPart11Bridge();
    if (!d) return null;
    if (!isPart11NotInspectionReady(d)) return null;   // Inspection-Ready ⇒ no nag
    return d;
  };
  const [b, setB] = useState<CfrPart11Bridge | null>(() => read());

  // Refresh on focus so a freshly-saved Part 11 result in another tab is
  // picked up without a hard reload (matches the Kojie page's own pattern).
  useEffect(() => {
    const refresh = () => setB(read());
    window.addEventListener("focus", refresh);
    return () => window.removeEventListener("focus", refresh);
  }, []);

  if (!b) return null;

  const isSignificant = b.verdict === "Significant Risk";
  const tone = isSignificant
    ? { border: "border-rose-500/30",  bg: "bg-rose-500/5",  text: "text-rose-300",  iconText: "text-rose-400"  }
    : { border: "border-amber-500/30", bg: "bg-amber-500/5", text: "text-amber-300", iconText: "text-amber-400" };

  // Group failed controls by category for the dashboard summary.
  const byCategory: Record<string, typeof b.failedControls> = {};
  for (const c of b.failedControls) {
    (byCategory[c.category] = byCategory[c.category] || []).push(c);
  }

  const dismiss = () => {
    try { localStorage.removeItem("kojie_bridge_cfr_part11"); } catch { /* SSR / disabled storage */ }
    setB(null);
  };

  return (
    <div className={`rounded-2xl border ${tone.border} ${tone.bg} p-4 flex items-start gap-3 animate-in fade-in slide-in-from-top-2 duration-300`}>
      <ClipboardCheck className={`w-5 h-5 ${tone.iconText} shrink-0 mt-0.5`} />
      <div className="flex-1 min-w-0 space-y-2">
        <div className="flex items-center justify-between gap-2">
          <h3 className="font-bold text-sm text-foreground">
            21 CFR Part 11 — {b.verdict}
          </h3>
          <button onClick={dismiss} className="text-muted-foreground hover:text-foreground" aria-label="Dismiss">
            <X className="w-4 h-4" />
          </button>
        </div>

        <p className="text-xs text-muted-foreground leading-relaxed">
          The latest Kojie · 21 CFR Part 11 self-assessment scored{" "}
          <span className={`font-mono ${tone.text}`}>{b.weightedScorePct} %</span>{" "}
          across {b.applicableCount} applicable controls
          {b.naCount > 0 && <> ({b.naCount} marked N/A)</>}.{" "}
          {isSignificant
            ? "An FDA inspection at this readiness level would likely surface 483 observations on multiple Subparts."
            : "Material gaps remain; close them before scheduling an FDA Part 11 inspection."}
        </p>

        <div className="grid sm:grid-cols-3 gap-2 text-[11px] font-mono">
          <Stat label="Met"     value={b.metCount}     hue="emerald" />
          <Stat label="Partial" value={b.partialCount} hue="amber"   />
          <Stat label="Not Met" value={b.notMetCount}  hue="rose"    />
        </div>

        {b.failedControls.length > 0 && (
          <div className="space-y-1.5">
            <div className="text-[11px] font-mono uppercase tracking-wider text-muted-foreground flex items-center gap-1.5">
              <AlertTriangle className="w-3 h-3" /> Outstanding Controls ({b.failedControls.length})
            </div>
            <div className="flex flex-wrap gap-1.5">
              {Object.entries(byCategory).map(([cat, items]) => (
                <span key={cat} className={`px-2 py-0.5 rounded border ${tone.border} ${tone.bg} ${tone.text} text-[10px] font-mono`}>
                  {cat}: {items.length}
                </span>
              ))}
            </div>
            <ul className="space-y-0.5 text-[11px] font-mono text-muted-foreground/80">
              {b.failedControls.slice(0, 5).map((c) => (
                <li key={c.id} className="flex items-center gap-1.5">
                  <span className={c.status === "not-met" ? "text-rose-300" : "text-amber-300"}>
                    {c.status === "not-met" ? "✕" : "◐"}
                  </span>
                  <span className="text-foreground">{c.cfr}</span>
                  <span className="opacity-60">· {c.category}</span>
                </li>
              ))}
              {b.failedControls.length > 5 && (
                <li className="opacity-60">· {b.failedControls.length - 5} more — open the assessor for the full list</li>
              )}
            </ul>
          </div>
        )}

        <div className="flex items-center gap-2 flex-wrap pt-1">
          <a href={`${window.location.origin}/kojie-tools/cfr-part-11-assessor`} target="_blank" rel="noopener noreferrer"
             className={`inline-flex items-center gap-1 text-[10px] font-mono ${tone.text} hover:underline`}>
            Open Part 11 Assessor <ExternalLink className="w-2.5 h-2.5" />
          </a>
          <span className="text-[10px] font-mono text-muted-foreground inline-flex items-center gap-1">
            <ShieldCheck className="w-3 h-3" />
            bridged {Math.max(0, Math.round((Date.now() - b._ts) / 60000))} min ago
          </span>
        </div>
      </div>
    </div>
  );
}

function Stat({ label, value, hue }: { label: string; value: number; hue: "emerald" | "amber" | "rose" }) {
  const tones = {
    emerald: "text-emerald-300 border-emerald-500/30 bg-emerald-500/10",
    amber:   "text-amber-300   border-amber-500/30   bg-amber-500/10",
    rose:    "text-rose-300    border-rose-500/30    bg-rose-500/10",
  } as const;
  return (
    <div className={`px-2 py-1.5 rounded border ${tones[hue]}`}>
      <div className="opacity-70">{label}</div>
      <div className="text-base font-bold">{value}</div>
    </div>
  );
}
