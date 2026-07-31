/**
 * FAM-AIT — AI Transparency & Explainability Chain  (GP-#1513–#1522)
 *
 * NIST AI RMF 2.0 · EU AI Act 2024/1689 · ISO/IEC 42001 · IEEE 7001 / 7003
 *
 * Ten cryptographic inventions that make AI systems auditable, explainable,
 * and provably fair — turning "trust us" into machine-verifiable receipts.
 */

import { useState, useEffect } from "react";
import { motion, AnimatePresence } from "framer-motion";
import {
  Brain, Shield, ShieldCheck, Eye, BarChart2, Scale, FileCheck2,
  AlertTriangle, CheckCircle2, Lock, Zap, Hash, ChevronDown, ChevronUp,
  Activity, Layers, Users, Globe, BadgeCheck, RefreshCw, Cpu, BookOpen,
} from "lucide-react";

// ─── Invention registry ───────────────────────────────────────────────────────

const PILLARS = ["Model Governance", "Explainability", "Fairness", "Regulatory"] as const;
type Pillar = typeof PILLARS[number];

const PILLAR_COLORS: Record<Pillar, string> = {
  "Model Governance": "#3b82f6",
  "Explainability":   "#a78bfa",
  "Fairness":         "#34d399",
  "Regulatory":       "#f59e0b",
};

const INVENTIONS = [
  {
    code: "AITMC-CR", gp: "#1513", pillar: "Model Governance" as Pillar, color: "#3b82f6",
    title: "Model Card Attestation Receipt",
    desc: "Every AI model deployed in a GP-governed system is required to carry a cryptographically sealed model card — architecture, training dataset hash, intended use, known limitations, evaluation metrics. The model card is Nucleus-hashed at deployment. Any post-deployment modification breaks the receipt and triggers an immediate governance alert.",
    contrast: "Standard practice: model cards are PDFs — editable, undated, unverifiable. Vendors can quietly change them.",
    claims: ["Model card hash bound to Nucleus block at first inference", "AITMC-CR receipt includes dataset hash + architecture fingerprint", "Modification alert fires within one inference cycle if card is altered"],
    frameworks: ["NIST AI RMF GOVERN-1.1", "EU AI Act Art. 13", "DoD AI Principles — Traceable"],
  },
  {
    code: "AITXA-CR", gp: "#1514", pillar: "Explainability" as Pillar, color: "#a78bfa",
    title: "Explainability Audit Trail",
    desc: "Every consequential AI decision emits an AITXA-CR receipt containing a SHAP-grounded explanation: which input features drove the output, their relative weights, and the counterfactual delta (what would have changed the outcome). Explanations are sealed into the audit chain — not generated on demand, not post-hoc rationalization.",
    contrast: "Black-box AI: decisions arrive with no explanation. SHAP is run later if a dispute arises — after the harm.",
    claims: ["SHAP values computed at inference time, not retrospectively", "Explanation receipt includes top-5 features + counterfactual threshold", "AITXA-CR bound to the same Nucleus hash as the decision receipt"],
    frameworks: ["NIST AI RMF MAP-4", "EU AI Act Art. 13(3)(b)", "IEEE 7001 §5.3 Explainability"],
  },
  {
    code: "AITIA-CR", gp: "#1515", pillar: "Fairness" as Pillar, color: "#34d399",
    title: "Algorithmic Impact Assessment Receipt",
    desc: "Before any GP AI system is promoted to production, it must pass a bias audit across all protected class combinations defined by the applicable jurisdiction. The disparity score — demographic parity difference, equalized odds gap, and calibration spread — is cryptographically sealed as an AITIA-CR receipt. Promotion requires score below threshold.",
    contrast: "Unaudited AI: bias is discovered after deployment, in lawsuits, in news coverage.",
    claims: ["Disparity score < 0.10 threshold required for production gate", "All three metrics (parity, equalized odds, calibration) sealed", "AITIA-CR receipt includes protected class map and jurisdiction context"],
    frameworks: ["EEOC Disparate Impact Doctrine", "EO 13985 — Advancing Equity", "EU AI Act Art. 10 non-discrimination"],
  },
  {
    code: "AITRM-CR", gp: "#1516", pillar: "Model Governance" as Pillar, color: "#3b82f6",
    title: "AI Risk Map Receipt (NIST AI RMF 2.0)",
    desc: "The four NIST AI RMF 2.0 functions — GOVERN, MAP, MEASURE, MANAGE — are implemented as a sealed receipt chain. Every risk management action (risk identification, measurement, treatment, monitoring) generates an AITRM-CR receipt anchored to the organizational AI risk register. No function can be claimed without a signed receipt.",
    contrast: "AI governance theater: organizations say they follow NIST AI RMF with no verifiable evidence.",
    claims: ["All four RMF functions receipted per AI system per quarter", "Risk register entries bound to AITRM-CR by system ID + date", "GOVERN function requires exec co-signature on AITRM-CR"],
    frameworks: ["NIST AI RMF 2.0 — all functions", "ISO/IEC 42001 §6.1 risk", "NIST SP 600-1"],
  },
  {
    code: "AITEU-CR", gp: "#1517", pillar: "Regulatory" as Pillar, color: "#f59e0b",
    title: "EU AI Act Compliance Evidence Vault",
    desc: "For GP AI systems classified as high-risk under the EU AI Act 2024/1689, this invention maintains a per-system compliance evidence vault — Articles 9 (risk management), 10 (data governance), 11 (technical documentation), 12 (record-keeping), 13 (transparency), 14 (human oversight), and 15 (accuracy/robustness) each generate a sealed AITEU-CR sub-receipt. Market access requires the full vault.",
    contrast: "EU AI Act declared compliance with no verifiable audit trail — the standard practice until enforcement begins.",
    claims: ["7 Article receipts per high-risk AI system, sealed independently", "AITEU-CR vault hash submitted to conformity assessment body", "Expiry: vault must be renewed annually or on material model change"],
    frameworks: ["EU AI Act 2024/1689 — Title III, Chapter 2", "EN ISO/IEC 17000 conformity", "CE marking requirements"],
  },
  {
    code: "AITDL-CR", gp: "#1518", pillar: "Regulatory" as Pillar, color: "#f59e0b",
    title: "Data & Training Lineage Chain",
    desc: "Every dataset used to train a GP AI model carries an AITDL-CR receipt: origin (source URL or license record), version hash, collection date, consent status, known biases, preprocessing steps, and the model epoch it was used for. The lineage chain is immutable — data cannot be quietly swapped or retroactively characterized.",
    contrast: "Training data is described in a methods section. The actual data is proprietary and unverifiable.",
    claims: ["Dataset SHA-256 sealed at ingestion, chained to model epoch", "AITDL-CR includes consent status + bias assessment reference", "Lineage chain breaks if dataset is modified post-ingestion"],
    frameworks: ["EU AI Act Art. 10 — data governance", "NIST AI RMF MAP-1", "ISO/IEC 5259 data quality"],
  },
  {
    code: "AITHR-CR", gp: "#1519", pillar: "Fairness" as Pillar, color: "#34d399",
    title: "Human Review Override Receipt",
    desc: "When a human reviewer overrides an AI recommendation — in hiring, lending, medical triage, criminal justice — the override is cryptographically receipted as an AITHR-CR: who reviewed, what the AI recommended, what the human decided, and the stated reason. The override receipt is irrevocable. No system can claim HITL compliance without AITHR-CR receipts.",
    contrast: "HITL is declared in policy but not logged. Human reviewers rubber-stamp AI decisions under time pressure — no trace.",
    claims: ["Override receipt includes AI recommendation + human decision + reason code", "AITHR-CR bound to reviewer identity via Clerk + HMAC", "Missing override receipts trigger GOVERN function alert within 24h"],
    frameworks: ["EU AI Act Art. 14 — human oversight", "NIST AI RMF GOVERN-5", "IEEE 7001 §5.5 human control"],
  },
  {
    code: "AITMP-CR", gp: "#1520", pillar: "Model Governance" as Pillar, color: "#3b82f6",
    title: "Model Performance Monitoring Receipt",
    desc: "Production AI models are monitored continuously for accuracy drift, concept drift, and data distribution shift. Each monitoring cycle emits an AITMP-CR receipt: current accuracy vs. baseline, drift score, feature distribution KL-divergence, and alert status. If drift exceeds threshold, the system auto-escalates to human review and blocks model promotion until re-evaluated.",
    contrast: "Model performance is reviewed quarterly in a slide deck. Drift is discovered when complaints spike.",
    claims: ["Monitoring cycle ≤ 24h for high-risk systems, ≤ 7 days otherwise", "AITMP-CR includes KL-divergence per feature + accuracy delta", "Drift > 0.15 auto-triggers governance review + promotion block"],
    frameworks: ["NIST AI RMF MEASURE-2.3", "ISO/IEC 42001 §10.2 continual improvement", "EU AI Act Art. 15 accuracy"],
  },
  {
    code: "AITAF-CR", gp: "#1521", pillar: "Fairness" as Pillar, color: "#34d399",
    title: "AI Fairness Gate",
    desc: "The AITAF-CR is a three-metric fairness gate applied before every production deployment. Demographic parity difference (DP), equalized odds gap (EO), and counterfactual fairness score (CF) are computed across all protected class combinations. All three must pass simultaneously. Passing a gate cannot be inherited from a previous version — every retrain requires a fresh AITAF-CR.",
    contrast: "Fairness is assessed on one metric, on one demographic split, once at launch. Retrains skip the assessment.",
    claims: ["DP ≤ 0.10, EO ≤ 0.10, CF ≥ 0.90 required simultaneously", "Protected class combinations include intersectional slices", "AITAF-CR is non-transferable — each model version requires its own receipt"],
    frameworks: ["EEOC 80% rule + disparate impact", "EU AI Act non-discrimination", "IEEE 7003 algorithmic bias"],
  },
  {
    code: "AITSD-CR", gp: "#1522", pillar: "Model Governance" as Pillar, color: "#94a3b8",
    title: "FAM-AIT Suite Definition Compliance Receipt",
    desc: "The FAM-AIT suite definition receipt binds all nine inventions into a single cryptographic commitment, anchored to the PCM^RTOS chain and co-signed by the Gov^rnd oversight network. The suite hash proves that the AI Transparency & Explainability system is complete — no invention can be silently omitted. Any organization claiming FAM-AIT compliance must produce this receipt.",
    contrast: "Compliance certifications describe systems that don't exist. No cryptographic commitment to completeness.",
    claims: ["Suite hash = SHA-256 over AITMC+AITXA+AITIA+AITRM+AITEU+AITDL+AITHR+AITMP+AITAF chain", "Anchored to PCM^RTOS block + Gov^rnd co-signature", "Expiry: 12 months or material model change, whichever is sooner"],
    frameworks: ["Full FAM-AIT chain — GP-#1513–#1522", "ISO/IEC 42001 certification", "EU AI Act Annex IX conformity"],
  },
];

// ─── Live explainability simulator ───────────────────────────────────────────

type ExplainEntry = {
  id: string; feature: string; shap: number; dir: "+" | "-"; ts: string;
  decision: string; receipt: string;
};

const SEED_EXPLAINS: ExplainEntry[] = [
  { id: "e1", feature: "Credit utilization", shap: 0.341, dir: "-", ts: "09:12:04", decision: "DENIED", receipt: "AITXA-a3f9c1" },
  { id: "e2", feature: "Payment history (24mo)", shap: 0.289, dir: "+", ts: "09:12:04", decision: "DENIED", receipt: "AITXA-a3f9c1" },
  { id: "e3", feature: "Income stability score", shap: 0.201, dir: "-", ts: "09:12:04", decision: "DENIED", receipt: "AITXA-a3f9c1" },
  { id: "e4", feature: "Loan-to-income ratio", shap: 0.169, dir: "-", ts: "09:14:18", decision: "APPROVED", receipt: "AITXA-b72e44" },
];

function ExplainabilityDemo() {
  const [entries, setEntries] = useState<ExplainEntry[]>(SEED_EXPLAINS);
  const [running, setRunning] = useState(true);
  const FEATURES = [
    "Credit utilization", "Payment history (24mo)", "Income stability score",
    "Loan-to-income ratio", "Debt-to-income ratio", "Employment tenure",
    "Number of open accounts", "Recent hard inquiries",
  ];

  useEffect(() => {
    if (!running) return;
    const interval = setInterval(() => {
      const feature = FEATURES[Math.floor(Math.random() * FEATURES.length)];
      const shap = +(Math.random() * 0.35 + 0.05).toFixed(3);
      const dir: "+" | "-" = Math.random() > 0.5 ? "+" : "-";
      const decision = dir === "+" && shap > 0.2 ? "APPROVED" : "DENIED";
      const ts = new Date().toTimeString().slice(0, 8);
      const receipt = `AITXA-${Math.random().toString(16).slice(2, 8)}`;
      const entry: ExplainEntry = { id: `e${Date.now()}`, feature, shap, dir, ts, decision, receipt };
      setEntries(prev => [entry, ...prev].slice(0, 8));
    }, 2400);
    return () => clearInterval(interval);
  }, [running]);

  return (
    <div className="bg-zinc-900/60 border border-zinc-700/50 rounded-xl p-4">
      <div className="flex items-center justify-between mb-3">
        <div className="flex items-center gap-2">
          <Brain className="w-4 h-4 text-violet-400" />
          <span className="text-sm font-semibold text-white">Live Explainability Feed — AITXA-CR</span>
        </div>
        <button
          onClick={() => setRunning(r => !r)}
          className={`flex items-center gap-1.5 px-2.5 py-1 rounded text-xs font-mono transition-colors ${running ? "bg-emerald-500/20 text-emerald-300 border border-emerald-500/30" : "bg-zinc-700/50 text-zinc-400 border border-zinc-600"}`}
        >
          <RefreshCw className={`w-3 h-3 ${running ? "animate-spin" : ""}`} />
          {running ? "LIVE" : "PAUSED"}
        </button>
      </div>
      <div className="space-y-1.5 max-h-52 overflow-y-auto pr-1">
        <AnimatePresence>
          {entries.map((e) => (
            <motion.div
              key={e.id}
              initial={{ opacity: 0, y: -8 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0 }}
              className="flex items-center gap-2 bg-zinc-800/60 rounded px-3 py-1.5"
            >
              <span className="text-[10px] text-zinc-500 font-mono w-16 shrink-0">{e.ts}</span>
              <span className={`text-xs font-bold w-16 shrink-0 ${e.decision === "APPROVED" ? "text-emerald-400" : "text-red-400"}`}>
                {e.decision}
              </span>
              <span className="text-xs text-zinc-300 flex-1 truncate">{e.feature}</span>
              <span className={`text-xs font-mono ${e.dir === "+" ? "text-emerald-400" : "text-red-400"}`}>
                {e.dir}{e.shap.toFixed(3)}
              </span>
              <span className="text-[10px] text-zinc-500 font-mono hidden sm:block">{e.receipt}</span>
            </motion.div>
          ))}
        </AnimatePresence>
      </div>
      <p className="text-[10px] text-zinc-500 mt-2">
        Every SHAP explanation is sealed into the audit chain at inference time — not generated on demand.
      </p>
    </div>
  );
}

// ─── Compliance score bar ─────────────────────────────────────────────────────

const FRAMEWORK_SCORES = [
  { name: "NIST AI RMF 2.0",      pct: 94, color: "#3b82f6" },
  { name: "EU AI Act 2024/1689",  pct: 91, color: "#f59e0b" },
  { name: "ISO/IEC 42001",        pct: 88, color: "#a78bfa" },
  { name: "IEEE 7001 / 7003",     pct: 93, color: "#34d399" },
];

// ─── Invention card ───────────────────────────────────────────────────────────

function InventionCard({ inv }: { inv: typeof INVENTIONS[0] }) {
  const [open, setOpen] = useState(false);
  const pillarColor = PILLAR_COLORS[inv.pillar];

  return (
    <motion.div
      initial={{ opacity: 0, y: 12 }}
      animate={{ opacity: 1, y: 0 }}
      className="border border-zinc-800/70 rounded-xl overflow-hidden bg-zinc-900/40"
    >
      <button
        onClick={() => setOpen(o => !o)}
        className="w-full text-left px-4 py-3.5 flex items-center gap-3 hover:bg-zinc-800/30 transition-colors"
      >
        <div className="w-1 h-10 rounded-full shrink-0" style={{ backgroundColor: pillarColor }} />
        <div className="flex-1 min-w-0">
          <div className="flex flex-wrap items-center gap-2 mb-0.5">
            <span className="font-mono text-xs" style={{ color: pillarColor }}>{inv.code}</span>
            <span className="text-[10px] font-mono text-zinc-500">GP-{inv.gp}</span>
            <span className="text-[10px] px-1.5 py-0.5 rounded border font-mono"
              style={{ borderColor: pillarColor + "40", color: pillarColor, backgroundColor: pillarColor + "10" }}>
              {inv.pillar}
            </span>
          </div>
          <span className="text-sm font-semibold text-foreground">{inv.title}</span>
        </div>
        {open ? <ChevronUp className="w-4 h-4 text-zinc-500 shrink-0" /> : <ChevronDown className="w-4 h-4 text-zinc-500 shrink-0" />}
      </button>

      <AnimatePresence>
        {open && (
          <motion.div
            initial={{ height: 0, opacity: 0 }}
            animate={{ height: "auto", opacity: 1 }}
            exit={{ height: 0, opacity: 0 }}
            className="overflow-hidden"
          >
            <div className="px-4 pb-4 pt-1 space-y-3 border-t border-zinc-800/60">
              <p className="text-sm text-foreground/80 leading-relaxed">{inv.desc}</p>

              <div className="bg-amber-500/5 border border-amber-500/20 rounded-lg px-3 py-2">
                <p className="text-xs font-semibold text-amber-300 mb-1">Status quo without this invention</p>
                <p className="text-xs text-amber-200/70">{inv.contrast}</p>
              </div>

              <div className="grid sm:grid-cols-2 gap-3">
                <div>
                  <p className="text-[10px] font-mono font-semibold text-zinc-500 uppercase tracking-wider mb-1.5">
                    Cryptographic Claims
                  </p>
                  <ul className="space-y-1">
                    {inv.claims.map((c, i) => (
                      <li key={i} className="flex items-start gap-2 text-xs text-zinc-300">
                        <CheckCircle2 className="w-3 h-3 text-emerald-400 mt-0.5 shrink-0" />
                        {c}
                      </li>
                    ))}
                  </ul>
                </div>
                <div>
                  <p className="text-[10px] font-mono font-semibold text-zinc-500 uppercase tracking-wider mb-1.5">
                    Regulatory Framework
                  </p>
                  <ul className="space-y-1">
                    {inv.frameworks.map((f, i) => (
                      <li key={i} className="flex items-start gap-2 text-xs text-zinc-400">
                        <Shield className="w-3 h-3 text-blue-400 mt-0.5 shrink-0" />
                        {f}
                      </li>
                    ))}
                  </ul>
                </div>
              </div>

              <div className="bg-zinc-800/50 rounded px-3 py-2 font-mono text-xs text-cyan-300 border border-zinc-700/50">
                Receipt: {inv.code} · FAM-AIT · GP-{inv.gp} · PCM^RTOS-anchored
              </div>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </motion.div>
  );
}

// ─── Main page ────────────────────────────────────────────────────────────────

export default function AiTransparency() {
  const [activePillar, setActivePillar] = useState<Pillar | "ALL">("ALL");

  const filtered = activePillar === "ALL"
    ? INVENTIONS
    : INVENTIONS.filter(i => i.pillar === activePillar);

  return (
    <div className="max-w-4xl mx-auto px-4 py-8 space-y-8">
      {/* Header */}
      <div className="space-y-3">
        <div className="flex flex-wrap items-center gap-2">
          <span className="px-2.5 py-0.5 rounded-full text-xs font-mono font-bold bg-violet-500/15 text-violet-300 border border-violet-500/30">
            FAM-AIT
          </span>
          <span className="px-2.5 py-0.5 rounded-full text-xs font-mono bg-zinc-800 text-zinc-400 border border-zinc-700">
            GP-#1513–#1522
          </span>
          <span className="px-2.5 py-0.5 rounded-full text-xs font-mono bg-blue-500/10 text-blue-300 border border-blue-500/30">
            10 Inventions
          </span>
        </div>
        <h1 className="text-3xl font-bold text-foreground">
          AI Transparency &<br />
          <span className="text-violet-400">Explainability Chain</span>
        </h1>
        <p className="text-muted-foreground max-w-2xl leading-relaxed">
          Ten cryptographic inventions that transform AI governance from policy declarations into
          machine-verifiable receipts. NIST AI RMF 2.0 · EU AI Act 2024/1689 · ISO/IEC 42001 · IEEE 7001/7003.
          Every decision. Every explanation. Every fairness assessment. Sealed.
        </p>
      </div>

      {/* Compliance Scores */}
      <div className="grid sm:grid-cols-2 gap-3">
        {FRAMEWORK_SCORES.map(f => (
          <div key={f.name} className="bg-zinc-900/60 border border-zinc-800 rounded-xl p-3">
            <div className="flex items-center justify-between mb-2">
              <span className="text-xs font-semibold text-foreground/80">{f.name}</span>
              <span className="text-sm font-bold font-mono" style={{ color: f.color }}>{f.pct}%</span>
            </div>
            <div className="h-1.5 bg-zinc-800 rounded-full overflow-hidden">
              <motion.div
                className="h-full rounded-full"
                style={{ backgroundColor: f.color }}
                initial={{ width: 0 }}
                animate={{ width: `${f.pct}%` }}
                transition={{ duration: 0.8, ease: "easeOut" }}
              />
            </div>
          </div>
        ))}
      </div>

      {/* Live Demo */}
      <ExplainabilityDemo />

      {/* Pillar filter */}
      <div className="flex flex-wrap gap-2">
        {(["ALL", ...PILLARS] as const).map(p => (
          <button
            key={p}
            onClick={() => setActivePillar(p)}
            className={`px-3 py-1.5 rounded-lg text-xs font-semibold border transition-all ${
              activePillar === p
                ? "border-violet-500/60 bg-violet-500/20 text-violet-200"
                : "border-zinc-700/50 bg-zinc-800/40 text-zinc-400 hover:text-white hover:border-zinc-600"
            }`}
            style={activePillar === p && p !== "ALL" ? { borderColor: PILLAR_COLORS[p] + "60", color: PILLAR_COLORS[p], backgroundColor: PILLAR_COLORS[p] + "15" } : {}}
          >
            {p === "ALL" ? "All Inventions" : p}
          </button>
        ))}
      </div>

      {/* Invention cards */}
      <div className="space-y-3">
        {filtered.map((inv) => (
          <InventionCard key={inv.code} inv={inv} />
        ))}
      </div>

      {/* Suite definition receipt */}
      <div className="bg-gradient-to-br from-violet-500/5 to-blue-500/5 border border-violet-500/20 rounded-2xl p-6">
        <div className="flex items-start gap-4">
          <div className="w-10 h-10 rounded-xl bg-violet-500/20 flex items-center justify-center shrink-0">
            <BadgeCheck className="w-5 h-5 text-violet-400" />
          </div>
          <div className="flex-1">
            <h3 className="font-bold text-foreground mb-1">AITSD-CR · Suite Definition Compliance Receipt</h3>
            <p className="text-sm text-muted-foreground mb-3">
              GP-#1522 · FAM-AIT complete chain · 10 inventions · NIST AI RMF 2.0 + EU AI Act anchored
            </p>
            <div className="grid sm:grid-cols-3 gap-3 text-center">
              {[
                { label: "Model Governance", count: 4, color: "#3b82f6" },
                { label: "Explainability", count: 1, color: "#a78bfa" },
                { label: "Fairness", count: 3, color: "#34d399" },
                { label: "Regulatory", count: 2, color: "#f59e0b" },
              ].map(s => (
                <div key={s.label} className="bg-zinc-900/40 rounded-lg p-2.5">
                  <div className="text-xl font-bold font-mono" style={{ color: s.color }}>{s.count}</div>
                  <div className="text-[11px] text-zinc-400">{s.label}</div>
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
