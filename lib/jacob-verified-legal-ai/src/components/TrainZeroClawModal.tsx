/**
 * TrainZeroClawModal — verified-legal-ai
 *
 * SpiderClaw compliance training for Legal AI and Talent Scout documentation.
 * Legal AI handles PII (privilege, client data) and Talent Scout handles PII
 * (résumés, candidate data) — both require comprehensive regulatory coverage.
 */

import { useState, useEffect } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { ShieldCheck, X, CheckCircle2, AlertCircle, BookOpen, ChevronDown, ChevronUp } from "lucide-react";
import { API_BASE } from "@/lib/api";

const CATEGORIES: { key: string; label: string; group: string }[] = [
  { key: "cui-handling",      label: "CUI Handling Procedures",         group: "CUI & Platform" },
  { key: "platform-internal", label: "Platform Internal Governance",    group: "CUI & Platform" },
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
  { key: "cmmc-l2",           label: "CMMC Level 2 Controls",           group: "Defense" },
  { key: "dod-il5",           label: "DoD IL5 Requirements",            group: "Defense" },
  { key: "ot-ics",            label: "OT/ICS Compliance Docs",          group: "Defense" },
  { key: "nerc-cip",          label: "NERC CIP Standards",              group: "Defense" },
  { key: "stix-taxii",        label: "STIX/TAXII Threat Intel Feeds",   group: "Defense" },
  { key: "faa-uas",           label: "FAA/DoD UAS Regulations",         group: "Defense" },
  { key: "itar-ear",          label: "ITAR/EAR Export Controls",        group: "Defense" },
  { key: "cnsa-20",           label: "CNSA 2.0 Cryptography Reqs",      group: "Defense" },
  { key: "ics-cert",          label: "ICS-CERT Advisories",             group: "Defense" },
];

const CATEGORY_GROUPS = [...new Set(CATEGORIES.map(c => c.group))];

const VERTICALS = [
  { id: "legal",     label: "Legal",         icon: "⚖" },
  { id: "logistics", label: "Logistics IoT", icon: "📦" },
  { id: "nuclear",   label: "Nuclear",        icon: "☢" },
  { id: "defense",   label: "Defense",        icon: "⚓" },
  { id: "drone",     label: "Drone/UAS",      icon: "✈" },
  { id: "grid",      label: "Grid Energy",    icon: "⚡" },
  { id: "space",     label: "Space",          icon: "🛰" },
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

interface Receipt {
  receiptId: string; docHash: string; chainHead: string; ts: string;
  categoryLabel: string;
  scoreDelta: { vertical: string; label: string; before: number; after: number }[];
}

interface StatusVertical { id: string; covered: { key: string }[]; missing: { key: string }[] }

interface Props {
  onClose:          () => void;
  defaultVertical?: string;
  defaultCategory?: string;
  onScoreChange?:   () => void;
}

export function TrainZeroClawModal({ onClose, defaultVertical = "legal", defaultCategory, onScoreChange }: Props) {
  const [docTitle,   setDocTitle]   = useState("");
  const [category,   setCategory]   = useState(defaultCategory ?? "");
  const [selectedVs, setSelectedVs] = useState<string[]>([defaultVertical, "logistics"]);
  const [isCui,      setIsCui]      = useState(true);
  const [piiLevel,   setPiiLevel]   = useState<"none" | "contains-pii" | "high-pii">("contains-pii");
  const [docBody,    setDocBody]    = useState("");
  const [loading,    setLoading]    = useState(false);
  const [receipt,    setReceipt]    = useState<Receipt | null>(null);
  const [status,     setStatus]     = useState<StatusVertical[]>([]);
  const [gapOpen,    setGapOpen]    = useState(true);

  useEffect(() => {
    fetch(`${API_BASE}zeroclaw/train/status`)
      .then(r => r.json())
      .then(d => { if (d.ok) setStatus(d.verticals); })
      .catch(() => {});
  }, []);

  const toggleV = (id: string) =>
    setSelectedVs(vs => vs.includes(id) ? vs.filter(v => v !== id) : [...vs, id]);

  const submit = async () => {
    if (!docTitle.trim() || !category || selectedVs.length === 0) return;
    setLoading(true);
    try {
      const r = await fetch(`${API_BASE}zeroclaw/train`, {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ docTitle: docTitle.trim(), category, verticals: selectedVs, isCui, piiLevel, docBody }),
      });
      const d = await r.json();
      if (d.ok) {
        setReceipt(d);
        onScoreChange?.();
        setStatus(prev => prev.map(v => {
          if (!selectedVs.includes(v.id)) return v;
          if (v.covered.some(c => c.key === category)) return v;
          return { ...v, covered: [...v.covered, { key: category }], missing: v.missing.filter(c => c.key !== category) };
        }));
      }
    } finally { setLoading(false); }
  };

  const gapRows = selectedVs.map(vid => {
    const sv = status.find(s => s.id === vid);
    const req = VERTICAL_REQUIREMENTS[vid] ?? [];
    const covered = sv ? sv.covered.map(c => c.key) : ["cui-handling", "platform-internal"];
    return { vid, label: VERTICALS.find(v => v.id === vid)?.label ?? vid, req, covered };
  });

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
      <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
        className="absolute inset-0 bg-black/70 backdrop-blur-sm" onClick={onClose} />
      <motion.div
        initial={{ opacity: 0, y: 32, scale: 0.97 }} animate={{ opacity: 1, y: 0, scale: 1 }}
        exit={{ opacity: 0, y: 16, scale: 0.98 }} transition={{ type: "spring", damping: 24, stiffness: 320 }}
        className="relative z-10 w-full max-w-2xl bg-[#0a0f1e] border border-violet-500/30 rounded-2xl shadow-2xl overflow-hidden max-h-[90vh] flex flex-col"
      >
        <div className="flex items-center justify-between px-5 py-4 border-b border-white/10 bg-violet-950/30 shrink-0">
          <div className="flex items-center gap-3">
            <div className="w-8 h-8 rounded-lg bg-violet-500/15 border border-violet-500/30 flex items-center justify-center">
              <ShieldCheck className="w-4 h-4 text-violet-400" />
            </div>
            <div>
              <div className="text-sm font-bold text-violet-300">Train SpiderClaw</div>
              <div className="text-[10px] font-mono text-white/40">Legal AI + Talent Scout · CUI + PII Training · FAM-ZC GP-#138–#143</div>
            </div>
          </div>
          <button onClick={onClose} className="text-white/40 hover:text-white/80 transition-colors"><X className="w-4 h-4" /></button>
        </div>

        <div className="overflow-y-auto flex-1">
          <AnimatePresence mode="wait">
            {receipt ? (
              <motion.div key="receipt" initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} className="p-5 space-y-5">
                <div className="flex items-center gap-2">
                  <CheckCircle2 className="w-5 h-5 text-emerald-400" />
                  <span className="text-base font-bold text-emerald-400">Training Doc Sealed</span>
                </div>
                <div className="rounded-xl border border-emerald-500/20 bg-emerald-500/5 p-4 space-y-2">
                  {[["Category", receipt.categoryLabel], ["Receipt ID", receipt.receiptId], ["Doc Hash", receipt.docHash], ["Chain Head", receipt.chainHead], ["Timestamp", new Date(receipt.ts).toLocaleString()]].map(([k, v]) => (
                    <div key={k} className="flex items-start gap-3">
                      <span className="text-xs font-mono text-white/40 shrink-0 w-24">{k}</span>
                      <span className="text-xs font-mono text-white/80 break-all">{v}</span>
                    </div>
                  ))}
                </div>
                {receipt.scoreDelta.filter(d => d.after > d.before).length > 0 && (
                  <div className="space-y-2">
                    <div className="text-xs font-mono uppercase tracking-widest text-white/40">Compliance Score Updates</div>
                    {receipt.scoreDelta.filter(d => d.after > d.before).map(d => (
                      <div key={d.vertical} className="flex items-center gap-3 text-xs font-mono">
                        <span className="text-white/60 w-32">{d.label}</span>
                        <span className="text-white/40">{d.before}%</span>
                        <span className="text-white/30">→</span>
                        <span className={`font-bold ${d.after === 100 ? "text-emerald-400" : "text-violet-400"}`}>{d.after === 100 ? "✓ 100%" : `${d.after}%`}</span>
                      </div>
                    ))}
                  </div>
                )}
                <div className="flex gap-3">
                  <button onClick={() => { setReceipt(null); setDocTitle(""); setCategory(""); setDocBody(""); }}
                    className="flex-1 py-2.5 rounded-lg border border-violet-500/30 bg-violet-500/10 text-violet-300 text-sm font-mono font-bold hover:bg-violet-500/20 transition-colors">
                    Submit Another
                  </button>
                  <button onClick={onClose}
                    className="flex-1 py-2.5 rounded-lg border border-white/10 bg-white/5 text-white/50 text-sm font-mono hover:bg-white/10 transition-colors">
                    Close
                  </button>
                </div>
              </motion.div>
            ) : (
              <motion.div key="form" initial={{ opacity: 0 }} animate={{ opacity: 1 }} className="p-5 space-y-5">
                {/* Legal AI + Talent Scout PII callout */}
                <div className="rounded-lg border border-amber-500/30 bg-amber-500/8 p-3">
                  <div className="flex items-center gap-2 mb-1">
                    <AlertCircle className="w-3.5 h-3.5 text-amber-400" />
                    <span className="text-xs font-mono font-bold text-amber-400">PII RISK PLATFORMS</span>
                  </div>
                  <p className="text-[11px] font-mono text-amber-200/70 leading-relaxed">
                    Legal AI handles privileged client documents. Talent Scout handles résumés and candidate data.
                    Both require complete regulatory training coverage. Submit relevant compliance docs below.
                  </p>
                </div>

                <div className="space-y-1.5">
                  <label className="text-xs font-mono uppercase tracking-widest text-white/40">Document Title *</label>
                  <input value={docTitle} onChange={e => setDocTitle(e.target.value)}
                    placeholder="e.g. ABA Model Rules of Professional Conduct Implementation Guide"
                    className="w-full rounded-lg border border-white/10 bg-white/5 px-3 py-2.5 text-sm font-mono text-white/90 placeholder:text-white/20 focus:outline-none focus:border-violet-500/50 focus:bg-white/8 transition-colors" />
                </div>

                <div className="space-y-1.5">
                  <label className="text-xs font-mono uppercase tracking-widest text-white/40">Compliance Category *</label>
                  <select value={category} onChange={e => setCategory(e.target.value)}
                    className="w-full rounded-lg border border-white/10 bg-white/5 px-3 py-2.5 text-sm font-mono text-white/90 focus:outline-none focus:border-violet-500/50 transition-colors">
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

                <div className="space-y-2">
                  <label className="text-xs font-mono uppercase tracking-widest text-white/40">Applicable Verticals *</label>
                  <div className="flex flex-wrap gap-2">
                    {VERTICALS.map(v => (
                      <button key={v.id} type="button" onClick={() => toggleV(v.id)}
                        className={`text-xs font-mono px-3 py-1.5 rounded-lg border transition-all flex items-center gap-1.5 ${selectedVs.includes(v.id) ? "border-violet-500/50 bg-violet-500/15 text-violet-300" : "border-white/10 bg-white/5 text-white/40 hover:border-white/20 hover:bg-white/8"}`}>
                        <span>{v.icon}</span><span>{v.label}</span>
                      </button>
                    ))}
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-4">
                  <div className="space-y-2">
                    <label className="text-xs font-mono uppercase tracking-widest text-white/40">CUI Classification</label>
                    <button type="button" onClick={() => setIsCui(c => !c)}
                      className={`w-full flex items-center gap-2 px-3 py-2.5 rounded-lg border text-sm font-mono transition-all ${isCui ? "border-amber-500/40 bg-amber-500/10 text-amber-300" : "border-white/10 bg-white/5 text-white/40"}`}>
                      <span className={`w-3 h-3 rounded border-2 flex items-center justify-center shrink-0 ${isCui ? "border-amber-400 bg-amber-400" : "border-white/30"}`}>
                        {isCui && <span className="text-black text-[8px] font-bold">✓</span>}
                      </span>
                      CUI — Controlled Unclassified
                    </button>
                  </div>
                  <div className="space-y-2">
                    <label className="text-xs font-mono uppercase tracking-widest text-white/40">PII Sensitivity</label>
                    <select value={piiLevel} onChange={e => setPiiLevel(e.target.value as typeof piiLevel)}
                      className="w-full rounded-lg border border-white/10 bg-white/5 px-3 py-2.5 text-sm font-mono text-white/90 focus:outline-none focus:border-violet-500/50 transition-colors">
                      <option value="none">None</option>
                      <option value="contains-pii">Contains PII</option>
                      <option value="high-pii">High PII</option>
                    </select>
                  </div>
                </div>

                {selectedVs.length > 0 && (
                  <div className="rounded-lg border border-white/10 overflow-hidden">
                    <button type="button" onClick={() => setGapOpen(o => !o)}
                      className="w-full flex items-center justify-between px-4 py-2.5 bg-white/5 hover:bg-white/8 transition-colors">
                      <div className="flex items-center gap-2">
                        <AlertCircle className="w-3.5 h-3.5 text-amber-400" />
                        <span className="text-xs font-mono font-bold uppercase tracking-widest text-white/40">Compliance Gap</span>
                        {category && <span className="text-xs font-mono text-violet-400">— this covers: {catLabel(category)}</span>}
                      </div>
                      {gapOpen ? <ChevronUp className="w-3.5 h-3.5 text-white/30" /> : <ChevronDown className="w-3.5 h-3.5 text-white/30" />}
                    </button>
                    {gapOpen && (
                      <div className="divide-y divide-white/5">
                        {gapRows.map(({ vid, label, req, covered }) => {
                          const covKeys = req.filter(k => covered.includes(k));
                          const score = Math.round((covKeys.length / req.length) * 100);
                          return (
                            <div key={vid} className="px-4 py-3 space-y-2">
                              <div className="flex items-center justify-between">
                                <span className="text-xs font-mono font-bold text-white/70">{label}</span>
                                <span className={`text-xs font-mono px-1.5 py-0.5 rounded border ${score === 100 ? "text-emerald-400 border-emerald-500/30" : "text-amber-400 border-amber-500/30"}`}>{score}%</span>
                              </div>
                              <div className="flex flex-wrap gap-1.5">
                                {req.map(k => {
                                  const isCov = covered.includes(k);
                                  const isThis = k === category;
                                  return (
                                    <span key={k} className={`text-[10px] font-mono px-1.5 py-0.5 rounded border ${isThis ? "border-violet-500/50 bg-violet-500/15 text-violet-300 font-bold" : isCov ? "border-emerald-500/30 bg-emerald-500/8 text-emerald-400" : "border-rose-500/30 bg-rose-500/8 text-rose-400"}`}>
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

                <textarea value={docBody} onChange={e => setDocBody(e.target.value)} rows={4}
                  placeholder="Paste content, an excerpt, or describe what this document covers…"
                  className="w-full rounded-lg border border-white/10 bg-white/5 px-3 py-2.5 text-sm font-mono text-white/90 placeholder:text-white/20 focus:outline-none focus:border-violet-500/50 transition-colors resize-none" />

                <button type="button" onClick={submit}
                  disabled={loading || !docTitle.trim() || !category || selectedVs.length === 0}
                  className="w-full py-3 rounded-xl bg-violet-500/15 border border-violet-500/40 text-violet-300 font-mono font-bold text-sm hover:bg-violet-500/25 transition-all disabled:opacity-40 disabled:cursor-not-allowed flex items-center justify-center gap-2">
                  {loading ? <><span className="animate-spin">⟳</span> Sealing…</> : <><BookOpen className="w-4 h-4" /> Submit Training Doc →</>}
                </button>
              </motion.div>
            )}
          </AnimatePresence>
        </div>
      </motion.div>
    </div>
  );
}
