import { useState } from "react";
import { Shield, ShieldCheck, AlertTriangle, Lock, Eye, Database, ExternalLink, ChevronDown, ChevronUp } from "lucide-react";

interface ScanResult {
  label: string;
  status: "CLEARED" | "FLAGGED" | "SCANNING";
  detail: string;
  tag: string;
}

const BASE_URL = import.meta.env.BASE_URL.replace(/\/$/, "");

async function runShieldScan(scenario: "clean" | "risk"): Promise<{
  disposition: "CLEARED" | "FLAGGED";
  scans: ScanResult[];
  dlkpTag: string;
}> {
  const KEY = new Uint8Array(32);
  const cryptoKey = await crypto.subtle.importKey("raw", KEY, { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);

  const isRisk = scenario === "risk";

  const piiScan = {
    outputHash: crypto.randomUUID(),
    piiEntitiesFound: isRisk ? ["John R. Carter (client, Matter-2024-0091)", "SSN: ***-**-9172"] : [],
    crossMatterScore: isRisk ? 0.71 : 0.04,
    verbatimOverlapPct: isRisk ? 0.82 : 0.03,
    matterRef: "Matter-2026-0412",
    timestamp: new Date().toISOString(),
  };

  const msg = new TextEncoder().encode(JSON.stringify(piiScan));
  const sig = await crypto.subtle.sign("HMAC", cryptoKey, msg);
  const tag = Array.from(new Uint8Array(sig)).slice(0, 10).map(b => b.toString(16).padStart(2, "0")).join("");

  const scans: ScanResult[] = [
    {
      label: "PII Gate",
      status: isRisk ? "FLAGGED" : "CLEARED",
      detail: isRisk
        ? `PII_LEAKAGE_CANDIDATE: ${piiScan.piiEntitiesFound.join(", ")} — entity matches from different matter detected`
        : "No PII entities found matching known client registry — output cleared",
      tag: tag.slice(0, 8),
    },
    {
      label: "Cross-Matter Contamination",
      status: isRisk ? "FLAGGED" : "CLEARED",
      detail: isRisk
        ? `CROSS_MATTER_CANDIDATE: similarity score ${piiScan.crossMatterScore} vs threshold 0.60 — ABA Rule 1.7 conflict review triggered`
        : `Similarity score ${piiScan.crossMatterScore} — well below 0.60 threshold — no cross-matter signal`,
      tag: tag.slice(2, 10),
    },
    {
      label: "Verbatim Reproduction",
      status: isRisk ? "FLAGGED" : "CLEARED",
      detail: isRisk
        ? `MEMORIZED_CONTENT_CANDIDATE: ${piiScan.verbatimOverlapPct}% N-gram overlap exceeds 0.5% threshold — traces to training corpus segment`
        : `N-gram overlap ${piiScan.verbatimOverlapPct}% — below 0.5% threshold — output originates from inference, not memorized reproduction`,
      tag: tag.slice(4, 12),
    },
  ];

  return {
    disposition: isRisk ? "FLAGGED" : "CLEARED",
    scans,
    dlkpTag: tag,
  };
}

export function AiGovernerShield() {
  const [expanded, setExpanded] = useState(false);
  const [scanning, setScanning] = useState(false);
  const [result, setResult] = useState<Awaited<ReturnType<typeof runShieldScan>> | null>(null);

  async function scan(scenario: "clean" | "risk") {
    setScanning(true);
    setResult(null);
    const r = await runShieldScan(scenario);
    setResult(r);
    setScanning(false);
  }

  return (
    <section className="py-12 px-6 max-w-4xl mx-auto w-full">
      {/* Header card */}
      <div className="rounded-2xl border border-violet-500/30 bg-gradient-to-br from-violet-950/30 to-background overflow-hidden">
        {/* Shield banner */}
        <div className="px-6 py-5 flex items-start gap-4 border-b border-violet-500/20">
          <div className="relative shrink-0 mt-0.5">
            <div className="w-10 h-10 rounded-xl bg-violet-500/15 border border-violet-500/30 flex items-center justify-center">
              <ShieldCheck className="w-5 h-5 text-violet-400" />
            </div>
            <div className="absolute -bottom-0.5 -right-0.5 w-3 h-3 rounded-full bg-emerald-400 border-2 border-background" />
          </div>
          <div className="flex-1 min-w-0">
            <div className="flex items-center gap-2 mb-0.5">
              <span className="text-sm font-mono font-bold text-violet-400 uppercase tracking-widest">AI Governer Shield</span>
              <span className="text-[9px] font-mono px-1.5 py-0.5 rounded bg-emerald-500/15 border border-emerald-500/30 text-emerald-400 uppercase tracking-widest font-bold">Active</span>
            </div>
            <p className="text-sm text-white/50 leading-relaxed">
              Every output sealed with training provenance, memorization detection, and the data leakage gate before attorney delivery — TPRV-CR · TMEM-CR · DLKP-CR.
            </p>
          </div>
          <button
            onClick={() => setExpanded(e => !e)}
            className="shrink-0 p-2 rounded-lg hover:bg-white/5 text-white/30 hover:text-white/60 transition-colors"
          >
            {expanded ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
          </button>
        </div>

        {/* Status pillars */}
        <div className="grid grid-cols-3 divide-x divide-violet-500/10">
          {[
            { icon: <Database className="w-4 h-4" />, label: "Training Provenance", sub: "TPRV-CR sealed", color: "text-violet-400" },
            { icon: <Eye className="w-4 h-4" />, label: "Memorization Check", sub: "TMEM-CR risk: LOW", color: "text-purple-400" },
            { icon: <Lock className="w-4 h-4" />, label: "Output Shield", sub: "DLKP-CR active", color: "text-emerald-400" },
          ].map(p => (
            <div key={p.label} className="px-5 py-4 flex items-center gap-3">
              <div className={`${p.color} shrink-0`}>{p.icon}</div>
              <div>
                <div className={`text-xs font-mono font-semibold ${p.color}`}>{p.label}</div>
                <div className="text-[10px] font-mono text-white/30">{p.sub}</div>
              </div>
            </div>
          ))}
        </div>

        {/* Expanded: live demo */}
        {expanded && (
          <div className="border-t border-violet-500/20 p-6 space-y-4">
            <div>
              <div className="text-[10px] font-mono font-bold uppercase tracking-widest text-violet-400 mb-1">Live Demo — DLKP-CR Output Shield</div>
              <p className="text-[10px] font-mono text-white/40 leading-relaxed">
                WebCrypto HMAC-SHA-256 in browser. Simulates a clean inference output (all scans cleared) vs a risk scenario (PII detected, cross-matter contamination candidate, verbatim overlap flagged).
              </p>
            </div>
            <div className="flex gap-3 flex-wrap">
              <button
                onClick={() => scan("clean")}
                disabled={scanning}
                className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-emerald-500/10 border border-emerald-500/30 text-emerald-400 text-xs font-mono font-bold hover:bg-emerald-500/20 disabled:opacity-50 transition-colors"
              >
                <ShieldCheck className="w-3.5 h-3.5" />
                {scanning ? "Scanning…" : "✓ Clean output — all gates cleared"}
              </button>
              <button
                onClick={() => scan("risk")}
                disabled={scanning}
                className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-red-500/10 border border-red-500/30 text-red-400 text-xs font-mono font-bold hover:bg-red-500/20 disabled:opacity-50 transition-colors"
              >
                <AlertTriangle className="w-3.5 h-3.5" />
                {scanning ? "Scanning…" : "✗ Risk scenario — PII + cross-matter + verbatim"}
              </button>
            </div>

            {result && (
              <div className="space-y-2">
                <div className={`rounded-xl border px-4 py-3 flex items-center gap-3 ${result.disposition === "CLEARED" ? "border-emerald-500/30 bg-emerald-500/5" : "border-red-500/30 bg-red-500/5"}`}>
                  {result.disposition === "CLEARED"
                    ? <ShieldCheck className="w-4 h-4 text-emerald-400 shrink-0" />
                    : <AlertTriangle className="w-4 h-4 text-red-400 shrink-0" />}
                  <div>
                    <div className={`font-mono text-xs font-bold ${result.disposition === "CLEARED" ? "text-emerald-400" : "text-red-400"}`}>
                      DLKP-CR SHIELD: {result.disposition} — output {result.disposition === "CLEARED" ? "cleared for attorney delivery" : "FLAGGED · attorney review required before delivery"}
                    </div>
                    <div className="font-mono text-[10px] text-white/30 mt-0.5">dlkp_tag: {result.dlkpTag}</div>
                  </div>
                </div>
                {result.scans.map(s => (
                  <div
                    key={s.label}
                    className={`rounded-lg border p-3 ${s.status === "CLEARED" ? "border-emerald-500/20 bg-emerald-500/5" : "border-amber-500/20 bg-amber-500/5"}`}
                  >
                    <div className="flex items-center gap-2 mb-1">
                      {s.status === "CLEARED"
                        ? <Shield className="w-3 h-3 text-emerald-400" />
                        : <AlertTriangle className="w-3 h-3 text-amber-400" />}
                      <span className={`font-mono text-[10px] font-bold ${s.status === "CLEARED" ? "text-emerald-400" : "text-amber-400"}`}>{s.label}: {s.status}</span>
                    </div>
                    <p className="font-mono text-[9px] text-white/40 leading-relaxed">{s.detail}</p>
                    <div className="font-mono text-[9px] text-white/20 mt-0.5">scan_tag: {s.tag}</div>
                  </div>
                ))}
              </div>
            )}

            <div className="pt-2 border-t border-violet-500/10 flex items-center justify-between">
              <p className="text-[9px] font-mono text-white/25">TPRV-CR · TMEM-CR · DLKP-CR · Guardian Posse IP · preparing for filing</p>
              <a
                href={`${BASE_URL}/../guardianposse-grid/legal-ai-governer-bridge`}
                className="inline-flex items-center gap-1 text-[10px] font-mono text-violet-400 hover:text-violet-300 transition-colors"
              >
                <ExternalLink className="w-3 h-3" />
                Full technical brief
              </a>
            </div>
          </div>
        )}
      </div>
    </section>
  );
}
