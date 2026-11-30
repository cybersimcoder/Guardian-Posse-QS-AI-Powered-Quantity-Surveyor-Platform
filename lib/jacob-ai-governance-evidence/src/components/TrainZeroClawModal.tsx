/**
 * TrainZeroClawModal — guardian-qs
 *
 * Submit compliance training documentation for SpiderClaw.
 * Covers CUI, platform regs, Legal AI regs, Talent Scout regs, and all
 * vertical-specific standards. Each submission creates a PCM receipt
 * bound into the SpiderClaw training chain.
 */

import { useState, useEffect } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { ShieldCheck, X, CheckCircle2, AlertCircle, BookOpen, ChevronDown, ChevronUp } from "lucide-react";
import { getApiBase } from "@/lib/api";

// ── Category & vertical data (mirrors backend) ────────────────────────────────

const CATEGORIES: { key: string; label: string; group: string }[] = [
  { key: "cui-handling",      label: "CUI Handling Procedures",         group: "CUI & Platform" },
  { key: "platform-internal", label: "Platform Internal Governance",    group: "CUI & Platform" },
  { key: "cmmc-l2",           label: "CMMC Level 2 Controls",           group: "Defense & Cyber" },
  { key: "dod-il5",           label: "DoD IL5 Requirements",            group: "Defense & Cyber" },
  { key: "stix-taxii",        label: "STIX/TAXII Threat Intel Feeds",   group: "Defense & Cyber" },
  { key: "ot-ics",            label: "OT/ICS Compliance Docs",          group: "Defense & Cyber" },
  { key: "ics-cert",          label: "ICS-CERT Advisories",             group: "Defense & Cyber" },
  { key: "nerc-cip",          label: "NERC CIP Standards",              group: "Domain Regs" },
  { key: "faa-uas",           label: "FAA/DoD UAS Regulations",         group: "Domain Regs" },
  { key: "itar-ear",          label: "ITAR/EAR Export Controls",        group: "Domain Regs" },
  { key: "cnsa-20",           label: "CNSA 2.0 Cryptography Reqs",      group: "Domain Regs" },
  { key: "aba-model-rules",   label: "ABA Model Rules (Legal AI)",      group: "Legal AI" },
  { key: "nist-ai-rmf",       label: "NIST AI Risk Mgmt Framework",     group: "Legal AI" },
  { key: "eu-ai-act",         label: "EU AI Act Requirements",          group: "Legal AI" },
  { key: "pii-gdpr",          label: "PII/GDPR Handling Procedures",    group: "Legal AI" },
  { key: "state-bar",         label: "State Bar Ethics Opinions",       group: "Legal AI" },
  { key: "attorney-client",   label: "Attorney-Client Privilege Reqs",  group: "Legal AI" },
  { key: "eeoc",              label: "EEOC Guidelines",                 group: "Talent Scout" },
  { key: "fcra",              label: "FCRA Requirements",               group: "Talent Scout" },
  { key: "ccpa",              label: "CCPA/State Privacy Laws",         group: "Talent Scout" },
  { key: "state-employment",  label: "State Employment Law",            group: "Talent Scout" },
  { key: "ofccp",             label: "OFCCP/Affirmative Action Reqs",   group: "Talent Scout" },
  { key: "iot-standards",     label: "IoT Security Standards",          group: "Talent Scout" },
];

const CATEGORY_GROUPS = [...new Set(CATEGORIES.map(c => c.group))];

const VERTICALS: { id: string; label: string; icon: string }[] = [
  { id: "nuclear",   label: "Nuclear",          icon: "☢" },
  { id: "defense",   label: "Defense/Maritime",  icon: "⚓" },
  { id: "drone",     label: "Drone/UAS",         icon: "✈" },
  { id: "grid",      label: "Grid Energy",       icon: "⚡" },
  { id: "legal",     label: "Legal",             icon: "⚖" },
  { id: "logistics", label: "Logistics IoT",     icon: "📦" },
  { id: "space",     label: "Space",             icon: "🛰" },
];

const VERTICAL_REQUIREMENTS: Record<string, string[]> = {
  nuclear:   ["cui-handling", "platform-internal", "cmmc-l2", "ot-ics", "nerc-cip"],
  defense:   ["cui-handling", "platform-internal", "cmmc-l2", "dod-il5", "stix-taxii"],
  drone:     ["cui-handling", "platform-internal", "cmmc-l2", "dod-il5", "faa-uas"],
  grid:      ["cui-handling", "platform-internal", "nerc-cip", "ics-cert", "ot-ics"],
  legal:     ["cui-handling", "platform-internal", "aba-model-rules", "nist-ai-rmf", "eu-ai-act", "pii-gdpr", "state-bar", "attorney-client"],
  logistics: ["cui-handling", "platform-internal", "eeoc", "fcra", "ccpa", "iot-standards", "ofccp", "state-employment"],
  space:     ["cui-handling", "platform-internal", "itar-ear", "dod-il5", "cnsa-20"],
};

function catLabel(key: string) {
  return CATEGORIES.find(c => c.key === key)?.label ?? key;
}

// ── Types ─────────────────────────────────────────────────────────────────────

interface StatusVertical {
  id: string;
  covered: { key: string; label: string }[];
  missing:  { key: string; label: string }[];
}

interface Receipt {
  receiptId:     string;
  docHash:       string;
  chainHead:     string;
  ts:            string;
  categoryLabel: string;
  scoreDelta:    { vertical: string; label: string; before: number; after: number }[];
}

// ── Component ─────────────────────────────────────────────────────────────────

interface Props {
  onClose:          () => void;
  defaultVertical?: string;
  defaultCategory?: string;
  onScoreChange?:   () => void;
}

export function TrainZeroClawModal({ onClose, defaultVertical, defaultCategory, onScoreChange }: Props) {
  const apiBase = getApiBase();

  const [docTitle,   setDocTitle]   = useState("");
  const [category,   setCategory]   = useState(defaultCategory ?? "");
  const [selectedVs, setSelectedVs] = useState<string[]>(
    defaultVertical ? [defaultVertical] : ["nuclear", "defense", "legal"]
  );
  const [isCui,     setIsCui]     = useState(true);
  const [piiLevel,  setPiiLevel]  = useState<"none" | "contains-pii" | "high-pii">("none");
  const [docBody,   setDocBody]   = useState("");
  const [loading,   setLoading]   = useState(false);
  const [receipt,   setReceipt]   = useState<Receipt | null>(null);
  const [status,    setStatus]    = useState<StatusVertical[]>([]);
  const [gapOpen,   setGapOpen]   = useState(true);

  // Fetch current status for gap hints
  useEffect(() => {
    fetch(`${apiBase}/api/zeroclaw/train/status`)
      .then(r => r.json())
      .then(d => { if (d.ok) setStatus(d.verticals); })
      .catch(() => {});
  }, [apiBase]);

  const toggleVertical = (id: string) => {
    setSelectedVs(vs => vs.includes(id) ? vs.filter(v => v !== id) : [...vs, id]);
  };

  const submit = async () => {
    if (!docTitle.trim() || !category || selectedVs.length === 0) return;
    setLoading(true);
    try {
      const r = await fetch(`${apiBase}/api/zeroclaw/train`, {
        method:  "POST",
        headers: { "Content-Type": "application/json" },
        body:    JSON.stringify({ docTitle: docTitle.trim(), category, verticals: selectedVs, isCui, piiLevel, docBody }),
      });
      const d = await r.json();
      if (d.ok) {
        setReceipt(d);
        onScoreChange?.();
        // Update local status optimistically
        setStatus(prev => prev.map(v => {
          if (!selectedVs.includes(v.id)) return v;
          const alreadyCovered = v.covered.map(c => c.key);
          if (alreadyCovered.includes(category)) return v;
          const catObj = { key: category, label: catLabel(category) };
          return { ...v, covered: [...v.covered, catObj], missing: v.missing.filter(c => c.key !== category) };
        }));
      }
    } finally {
      setLoading(false);
    }
  };

  // Gap hints for selected verticals
  const gapRows = selectedVs.map(vid => {
    const sv = status.find(s => s.id === vid);
    const req = VERTICAL_REQUIREMENTS[vid] ?? [];
    const covered = sv ? sv.covered.map(c => c.key) : ["cui-handling", "platform-internal"];
    return { vid, label: VERTICALS.find(v => v.id === vid)?.label ?? vid, req, covered };
  });

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
      {/* Backdrop */}
      <motion.div
        initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
        className="absolute inset-0 bg-black/70 backdrop-blur-sm"
        onClick={onClose}
      />

      {/* Modal card */}
      <motion.div
        initial={{ opacity: 0, y: 32, scale: 0.97 }}
        animate={{ opacity: 1, y: 0,  scale: 1 }}
        exit={{ opacity: 0, y: 16, scale: 0.98 }}
        transition={{ type: "spring", damping: 24, stiffness: 320 }}
        className="relative z-10 w-full max-w-2xl bg-background border border-cyan-500/30 rounded-2xl shadow-2xl overflow-hidden max-h-[90vh] flex flex-col"
      >
        {/* Header */}
        <div className="flex items-center justify-between px-5 py-4 border-b border-border/50 bg-cyan-950/30 shrink-0">
          <div className="flex items-center gap-3">
            <div className="w-8 h-8 rounded-lg bg-cyan-500/15 border border-cyan-500/30 flex items-center justify-center">
              <ShieldCheck className="w-4 h-4 text-cyan-400" />
            </div>
            <div>
              <div className="text-sm font-bold text-cyan-400">Train SpiderClaw</div>
              <div className="text-[10px] font-mono text-muted-foreground/70">FAM-ZC · Compliance Training Hub · GP-#138–#143</div>
            </div>
          </div>
          <button onClick={onClose} className="text-muted-foreground/60 hover:text-foreground transition-colors">
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="overflow-y-auto flex-1">
          <AnimatePresence mode="wait">
            {receipt ? (
              /* ── Receipt view ── */
              <motion.div key="receipt" initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} className="p-5 space-y-5">
                <div className="flex items-center gap-2">
                  <CheckCircle2 className="w-5 h-5 text-emerald-400" />
                  <span className="text-base font-bold text-emerald-400">Training Doc Sealed</span>
                </div>

                <div className="rounded-xl border border-emerald-500/20 bg-emerald-500/5 p-4 space-y-2">
                  {[
                    ["Category",   receipt.categoryLabel],
                    ["Receipt ID", receipt.receiptId],
                    ["Doc Hash",   receipt.docHash],
                    ["Chain Head", receipt.chainHead],
                    ["Timestamp",  new Date(receipt.ts).toLocaleString()],
                  ].map(([k, v]) => (
                    <div key={k} className="flex items-start gap-3">
                      <span className="text-xs font-mono text-muted-foreground/60 shrink-0 w-24">{k}</span>
                      <span className="text-xs font-mono text-foreground/80 break-all">{v}</span>
                    </div>
                  ))}
                </div>

                {receipt.scoreDelta.filter(d => d.after > d.before).length > 0 && (
                  <div className="space-y-2">
                    <div className="text-xs font-mono uppercase tracking-widest text-muted-foreground">Compliance Score Updates</div>
                    {receipt.scoreDelta.filter(d => d.after > d.before).map(d => (
                      <div key={d.vertical} className="flex items-center gap-3">
                        <span className="text-xs font-mono text-foreground/70 w-36">{d.label}</span>
                        <div className="flex-1 h-2 bg-muted/30 rounded overflow-hidden">
                          <div className="h-full bg-amber-400/60 rounded transition-all" style={{ width: `${d.before}%` }} />
                        </div>
                        <span className="text-xs font-mono text-amber-300">{d.before}%</span>
                        <span className="text-xs font-mono text-muted-foreground/50">→</span>
                        <div className="flex-1 h-2 bg-muted/30 rounded overflow-hidden">
                          <div className={`h-full rounded transition-all ${d.after === 100 ? "bg-emerald-400" : "bg-cyan-400/60"}`} style={{ width: `${d.after}%` }} />
                        </div>
                        <span className={`text-xs font-mono font-bold ${d.after === 100 ? "text-emerald-400" : "text-cyan-400"}`}>
                          {d.after === 100 ? "✓ 100%" : `${d.after}%`}
                        </span>
                      </div>
                    ))}
                  </div>
                )}

                <div className="flex gap-3">
                  <button
                    onClick={() => { setReceipt(null); setDocTitle(""); setCategory(""); setDocBody(""); }}
                    className="flex-1 py-2.5 rounded-lg border border-cyan-500/30 bg-cyan-500/10 text-cyan-400 text-sm font-mono font-bold hover:bg-cyan-500/20 transition-colors"
                  >
                    Submit Another
                  </button>
                  <button
                    onClick={onClose}
                    className="flex-1 py-2.5 rounded-lg border border-border/50 bg-muted/10 text-muted-foreground text-sm font-mono hover:bg-muted/20 transition-colors"
                  >
                    Close
                  </button>
                </div>
              </motion.div>
            ) : (
              /* ── Form view ── */
              <motion.div key="form" initial={{ opacity: 0 }} animate={{ opacity: 1 }} className="p-5 space-y-5">

                {/* Doc title */}
                <div className="space-y-1.5">
                  <label className="text-xs font-mono uppercase tracking-widest text-muted-foreground">Document Title *</label>
                  <input
                    value={docTitle} onChange={e => setDocTitle(e.target.value)}
                    placeholder="e.g. CMMC Level 2 Control Implementation Guide"
                    className="w-full rounded-lg border border-border/50 bg-muted/20 px-3 py-2.5 text-sm font-mono text-foreground placeholder:text-muted-foreground/40 focus:outline-none focus:border-cyan-500/50 focus:bg-muted/30 transition-colors"
                  />
                </div>

                {/* Category */}
                <div className="space-y-1.5">
                  <label className="text-xs font-mono uppercase tracking-widest text-muted-foreground">Compliance Category *</label>
                  <select
                    value={category} onChange={e => setCategory(e.target.value)}
                    className="w-full rounded-lg border border-border/50 bg-muted/20 px-3 py-2.5 text-sm font-mono text-foreground focus:outline-none focus:border-cyan-500/50 transition-colors"
                  >
                    <option value="">— Select a category —</option>
                    {CATEGORY_GROUPS.map(group => (
                      <optgroup key={group} label={group}>
                        {CATEGORIES.filter(c => c.group === group).map(c => (
                          <option key={c.key} value={c.key}>{c.label}</option>
                        ))}
                      </optgroup>
                    ))}
                  </select>
                </div>

                {/* Applicable verticals */}
                <div className="space-y-2">
                  <label className="text-xs font-mono uppercase tracking-widest text-muted-foreground">Applicable Verticals *</label>
                  <div className="flex flex-wrap gap-2">
                    {VERTICALS.map(v => (
                      <button
                        key={v.id}
                        type="button"
                        onClick={() => toggleVertical(v.id)}
                        className={`text-xs font-mono px-3 py-1.5 rounded-lg border transition-all flex items-center gap-1.5 ${
                          selectedVs.includes(v.id)
                            ? "border-cyan-500/50 bg-cyan-500/15 text-cyan-400"
                            : "border-border/40 bg-muted/10 text-muted-foreground hover:border-border hover:bg-muted/20"
                        }`}
                      >
                        <span>{v.icon}</span>
                        <span>{v.label}</span>
                      </button>
                    ))}
                  </div>
                </div>

                {/* CUI + PII flags */}
                <div className="grid grid-cols-2 gap-4">
                  <div className="space-y-2">
                    <label className="text-xs font-mono uppercase tracking-widest text-muted-foreground">CUI Classification</label>
                    <button
                      type="button"
                      onClick={() => setIsCui(c => !c)}
                      className={`w-full flex items-center gap-2 px-3 py-2.5 rounded-lg border text-sm font-mono transition-all ${
                        isCui
                          ? "border-amber-500/40 bg-amber-500/10 text-amber-300"
                          : "border-border/40 bg-muted/10 text-muted-foreground"
                      }`}
                    >
                      <span className={`w-3 h-3 rounded border-2 flex items-center justify-center shrink-0 ${isCui ? "border-amber-400 bg-amber-400" : "border-muted-foreground/40"}`}>
                        {isCui && <span className="text-background text-[8px] font-bold">✓</span>}
                      </span>
                      CUI — Controlled Unclassified
                    </button>
                  </div>
                  <div className="space-y-2">
                    <label className="text-xs font-mono uppercase tracking-widest text-muted-foreground">PII Sensitivity</label>
                    <select
                      value={piiLevel} onChange={e => setPiiLevel(e.target.value as typeof piiLevel)}
                      className="w-full rounded-lg border border-border/50 bg-muted/20 px-3 py-2.5 text-sm font-mono text-foreground focus:outline-none focus:border-cyan-500/50 transition-colors"
                    >
                      <option value="none">None</option>
                      <option value="contains-pii">Contains PII</option>
                      <option value="high-pii">High PII</option>
                    </select>
                  </div>
                </div>

                {/* Compliance gap hint */}
                {selectedVs.length > 0 && (
                  <div className="rounded-lg border border-border/40 overflow-hidden">
                    <button
                      type="button"
                      onClick={() => setGapOpen(o => !o)}
                      className="w-full flex items-center justify-between px-4 py-2.5 bg-muted/20 hover:bg-muted/30 transition-colors"
                    >
                      <div className="flex items-center gap-2">
                        <AlertCircle className="w-3.5 h-3.5 text-amber-400" />
                        <span className="text-xs font-mono font-bold uppercase tracking-widest text-muted-foreground">
                          Compliance Gap
                        </span>
                        {category && (
                          <span className="text-xs font-mono text-cyan-400">
                            — this doc covers: {catLabel(category)}
                          </span>
                        )}
                      </div>
                      {gapOpen ? <ChevronUp className="w-3.5 h-3.5 text-muted-foreground/60" /> : <ChevronDown className="w-3.5 h-3.5 text-muted-foreground/60" />}
                    </button>
                    {gapOpen && (
                      <div className="divide-y divide-border/20">
                        {gapRows.map(({ vid, label, req, covered }) => {
                          const missingKeys = req.filter(k => !covered.includes(k));
                          const coveredKeys = req.filter(k => covered.includes(k));
                          const score = Math.round((coveredKeys.length / req.length) * 100);
                          return (
                            <div key={vid} className="px-4 py-3 space-y-2">
                              <div className="flex items-center justify-between">
                                <span className="text-xs font-mono font-bold text-foreground/80">{label}</span>
                                <span className={`text-xs font-mono px-1.5 py-0.5 rounded border ${score === 100 ? "text-emerald-400 border-emerald-500/40 bg-emerald-500/10" : score >= 60 ? "text-amber-400 border-amber-500/40 bg-amber-500/10" : "text-rose-400 border-rose-500/40 bg-rose-500/10"}`}>
                                  {score}%
                                </span>
                              </div>
                              <div className="flex flex-wrap gap-1.5">
                                {req.map(k => {
                                  const isCov = covered.includes(k);
                                  const isThis = k === category;
                                  return (
                                    <span key={k} className={`text-[10px] font-mono px-1.5 py-0.5 rounded border ${
                                      isThis ? "border-cyan-500/50 bg-cyan-500/15 text-cyan-400 font-bold" :
                                      isCov  ? "border-emerald-500/30 bg-emerald-500/8 text-emerald-400" :
                                               "border-rose-500/30 bg-rose-500/8 text-rose-400"
                                    }`}>
                                      {isCov ? "✓" : isThis ? "↑" : "✗"} {catLabel(k)}
                                    </span>
                                  );
                                })}
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    )}
                  </div>
                )}

                {/* Doc body */}
                <div className="space-y-1.5">
                  <label className="text-xs font-mono uppercase tracking-widest text-muted-foreground">
                    Document Body or Excerpt <span className="normal-case text-muted-foreground/50">(optional)</span>
                  </label>
                  <textarea
                    value={docBody} onChange={e => setDocBody(e.target.value)}
                    rows={4}
                    placeholder="Paste the document content, a key excerpt, or a description of what it covers…"
                    className="w-full rounded-lg border border-border/50 bg-muted/20 px-3 py-2.5 text-sm font-mono text-foreground placeholder:text-muted-foreground/40 focus:outline-none focus:border-cyan-500/50 focus:bg-muted/30 transition-colors resize-none"
                  />
                </div>

                {/* Submit */}
                <button
                  type="button"
                  onClick={submit}
                  disabled={loading || !docTitle.trim() || !category || selectedVs.length === 0}
                  className="w-full py-3 rounded-xl bg-cyan-500/15 border border-cyan-500/40 text-cyan-400 font-mono font-bold text-sm hover:bg-cyan-500/25 active:scale-[0.99] transition-all disabled:opacity-40 disabled:cursor-not-allowed flex items-center justify-center gap-2"
                >
                  {loading ? (
                    <><span className="animate-spin">⟳</span> Sealing…</>
                  ) : (
                    <><BookOpen className="w-4 h-4" /> Submit Training Doc →</>
                  )}
                </button>

                <p className="text-[10px] font-mono text-muted-foreground/40 text-center leading-relaxed">
                  Each submission creates a tamper-evident PCM receipt bound into the SpiderClaw training chain.
                  Marking CUI ensures this document is handled per FAR 52.204-21 / DFARS 252.204-7012.
                </p>
              </motion.div>
            )}
          </AnimatePresence>
        </div>
      </motion.div>
    </div>
  );
}
