/**
 * FAM-FIN — Financial Infrastructure / FFIEC + SWIFT Sovereignty  (GP-#1553–#1562)
 *
 * The global financial system runs on trust — FFIEC examination, SWIFT attestation,
 * PCI DSS compliance, AML chains, and settlement finality. None of it is cryptographic.
 * FAM-FIN makes every critical financial-infrastructure posture a GP receipt.
 *
 * From community banks to tier-1 clearing houses, the same chain applies.
 */

import { useState, useEffect } from "react";
import { motion, AnimatePresence } from "framer-motion";
import {
  Landmark, Shield, ShieldCheck, Lock, BarChart3, AlertTriangle,
  ChevronDown, ChevronUp, RefreshCw, BadgeCheck, FileCheck2, Hash,
  Activity, Layers, Network, Globe, Zap, CheckCircle2, TrendingUp,
  Building2, CreditCard, Search, FileText, Server, DollarSign,
} from "lucide-react";

// ─── Invention registry ───────────────────────────────────────────────────────

const PILLARS = ["Monetary Governance", "Risk Intelligence", "Regulatory Compliance", "Threat Defense"] as const;
type Pillar = typeof PILLARS[number];

const PILLAR_COLORS: Record<Pillar, string> = {
  "Monetary Governance":   "#10b981",
  "Risk Intelligence":     "#f59e0b",
  "Regulatory Compliance": "#3b82f6",
  "Threat Defense":        "#ef4444",
};

const INVENTIONS = [
  {
    code: "FINFF-CR", gp: "#1553", pillar: "Regulatory Compliance" as Pillar, color: "#3b82f6",
    title: "FFIEC Cyber Assessment Receipt",
    desc: "The FFIEC Cybersecurity Assessment Tool (CAT) maps an institution's Inherent Risk Profile against its Cybersecurity Maturity across five domains: Cyber Risk Management, Threat Intelligence, Cybersecurity Controls, External Dependency Management, and Cyber Incident Management. FINFF-CR cryptographically seals each domain assessment: the maturity rating earned (Baseline/Evolving/Intermediate/Advanced/Innovative), the evidence artifacts assessed, the examiner identity, and the assessment date. The gap between Inherent Risk and Maturity is the institution's regulatory exposure — FINFF-CR makes it a chain-bound datum, not an opinion.",
    contrast: "FFIEC CAT is a spreadsheet submitted to examiners. Self-assessments are narratives. Two examiners can rate the same institution at different maturity levels with no cryptographic resolution mechanism.",
    claims: [
      "FINFF-CR: CAT domain + maturity rating + evidence hash + examiner ID + assessment date",
      "Gap score: Inherent Risk level vs. Maturity level — delta sealed into receipt, not narrative",
      "Trend receipt: sequential FINFF-CRs form a maturity improvement chain — regulator-verifiable",
    ],
    frameworks: ["FFIEC CAT 2023 — Cybersecurity Assessment Tool", "OCC Heightened Standards — 12 CFR Part 30", "NIST CSF 2.0 — Cybersecurity Framework"],
  },
  {
    code: "FINSW-CR", gp: "#1554", pillar: "Monetary Governance" as Pillar, color: "#10b981",
    title: "SWIFT CSP Compliance Receipt",
    desc: "The SWIFT Customer Security Programme (CSP) mandates that all SWIFT users self-attest compliance with the Customer Security Controls Framework (CSCF) by December each year, and submit attestations to the SWIFT KYC Security Attestation (KYC-SA) registry. FINSW-CR makes this cryptographic: each mandatory control (there are 25 in CSCF v2025) generates a sub-receipt with the control ID, implementation evidence hash, assurance level, and attesting officer identity. The KYC-SA submission is the FINSW-CR suite receipt — not a form field.",
    contrast: "SWIFT CSP attestations are self-reported through a web portal. A major SWIFT fraud event (Bangladesh Bank heist: $81M, 2016) demonstrated that network connectivity does not equal operational security. Attestations cannot be independently verified against actual controls.",
    claims: [
      "FINSW-CR: CSCF v2025 control ID + implementation evidence hash + assurance level (Independent/Self)",
      "25 mandatory controls each generate a sub-receipt — aggregate = institution-level attestation chain",
      "KYC-SA submission hash referenced in FINSW-CR — bilateral verifiability with SWIFT registry",
    ],
    frameworks: ["SWIFT CSCF v2025 — Customer Security Controls Framework", "SWIFT KYC-SA — Security Attestation Registry", "ISO 27001:2022 — Information Security Management"],
  },
  {
    code: "FINPD-CR", gp: "#1555", pillar: "Regulatory Compliance" as Pillar, color: "#3b82f6",
    title: "Payment Data Integrity Receipt",
    desc: "PCI DSS 4.0 governs the protection of cardholder data (CHD) across any entity that stores, processes, or transmits payment card data. The standard's 12 requirements span network segmentation, access control, encryption, vulnerability management, and audit logging — across a Cardholder Data Environment (CDE) that may span cloud, on-premises, and third-party processors. FINPD-CR chains every CHD flow through the CDE: the data class, the processing node identity, the encryption attestation, and the path hash. PCI audits become a chain query — not a 3-month evidence collection exercise.",
    contrast: "PCI DSS compliance is assessed annually by a QSA. Between assessments, no continuous proof of data path integrity exists. Breaches (Target 2013, Home Depot 2014, Capital One 2019) occurred in PCI-compliant environments because compliance was point-in-time.",
    claims: [
      "FINPD-CR per CHD transaction flow: node identity + encryption attestation + path hash + scope boundary",
      "CDE boundary receipt: in-scope vs. out-of-scope systems cryptographically distinguished",
      "Continuous compliance: FINPD-CR chain replaces annual evidence collection with real-time proof",
    ],
    frameworks: ["PCI DSS 4.0 — Payment Card Industry Data Security Standard", "PCI SSC PA-DSS — Payment Application DSS", "Visa/Mastercard Network Security Rules"],
  },
  {
    code: "FINAC-CR", gp: "#1556", pillar: "Threat Defense" as Pillar, color: "#ef4444",
    title: "Anti-Money Laundering Receipt",
    desc: "The Bank Secrecy Act (BSA) and FinCEN's implementing rules require financial institutions to maintain AML programs: customer due diligence (CDD), beneficial ownership identification, transaction monitoring, and Suspicious Activity Report (SAR) filing. FINAC-CR chains every SAR: the triggering transaction graph (Nucleus-hashed), the analyst who flagged it, the pattern matched (structuring, layering, placement), the SAR narrative hash, and the FinCEN filing confirmation. The AML investigation chain is the investigation itself — admissible in federal prosecution without supplemental affidavits.",
    contrast: "AML systems generate alerts in proprietary databases. SAR investigations are documented in case management tools that are not connected to the FinCEN filing. If a bank's AML analyst is deposed, reconstructing the decision chain requires exporting from three systems.",
    claims: [
      "FINAC-CR: transaction graph hash + pattern type + analyst ID + SAR narrative hash + FinCEN reference",
      "CTR chain: Currency Transaction Reports linked to underlying transaction graph — 31 CFR §1010.311",
      "Investigation chain: alert-to-SAR-to-filing provable in a single receipt query, no system-jumping",
    ],
    frameworks: ["BSA/AML — Bank Secrecy Act", "FinCEN Rule 31 CFR Part 1010 — SAR/CTR requirements", "FATF Recommendations — Financial Action Task Force"],
  },
  {
    code: "FINST-CR", gp: "#1557", pillar: "Monetary Governance" as Pillar, color: "#10b981",
    title: "Settlement Integrity Receipt",
    desc: "Real-time gross settlement (RTGS) systems — Fedwire Funds Service, CHIPS, TARGET2 — process trillions of dollars daily in individually settled, irrevocable transfers. Settlement finality is the legal principle that once settled, a payment cannot be unwound. FINST-CR is the cryptographic proof of finality: the settlement system ID, the sending and receiving institution BICs, the amount and currency, the settlement timestamp, and the system-generated settlement confirmation hash. When a counterparty disputes finality, FINST-CR is the resolution — not a phone call to Fedwire operations.",
    contrast: "Settlement finality is operationally declared but not cryptographically proven. Fedwire provides end-of-day confirmation files. Intraday disputes are resolved through the Federal Reserve's operations desk — a human process with a business-day resolution window.",
    claims: [
      "FINST-CR: RTGS system ID + sender/receiver BICs + amount + timestamp + settlement confirmation hash",
      "ACH settlement chain: batch-level FINST-CR + item-level sub-receipts for return item disputes",
      "Correspondent banking chain: FINST-CR propagates through correspondent chains — NOSTRO/VOSTRO reconciliation automated",
    ],
    frameworks: ["Fedwire Funds Service — Federal Reserve Operating Circular 6", "CHIPS Rules — Clearing House Interbank Payments System", "BIS PFMI — Principles for Financial Market Infrastructures"],
  },
  {
    code: "FINRI-CR", gp: "#1558", pillar: "Risk Intelligence" as Pillar, color: "#f59e0b",
    title: "Risk Intelligence Receipt",
    desc: "Federal Reserve Supervision and Regulation 11-7 (SR 11-7) establishes the supervisory guidance for model risk management — the risk that models used in credit, market, liquidity, and operational risk generate incorrect outputs that drive bad decisions. FINRI-CR governs model governance: each model in production carries a receipt binding its version hash, validation date, validator identity, approved use cases, and performance metrics. When a model's output drives a credit decision that is later disputed, FINRI-CR is the proof that the model was validated, approved, and used within its authorized scope.",
    contrast: "Model risk management is documented in Word documents, Excel spreadsheets, and governance committee minutes. SR 11-7 examinations routinely cite institutions for 'inadequate documentation' — meaning the chain from model to decision cannot be reconstructed.",
    claims: [
      "FINRI-CR: model version hash + validation date + validator ID + approved use cases + performance snapshot",
      "Decision chain: credit/market/liquidity decision references FINRI-CR — model-to-outcome provable",
      "Model retirement: FINRI-CR closure receipt with replacement model reference — no orphaned decisions",
    ],
    frameworks: ["SR 11-7 — Supervisory Guidance on Model Risk Management", "OCC Model Risk Supervisory Guidance", "Basel III/IV — Internal Models Approach"],
  },
  {
    code: "FINOF-CR", gp: "#1559", pillar: "Regulatory Compliance" as Pillar, color: "#3b82f6",
    title: "Operational Resilience Receipt",
    desc: "The EU Digital Operational Resilience Act (DORA), effective January 2025, requires all EU financial entities to demonstrate ICT resilience — testing critical systems, managing third-party ICT providers, and proving recovery within impact tolerance thresholds for critical business functions. FINOF-CR governs each DORA requirement: ICT risk assessment hash, critical function identification with impact tolerance bounds, TLPT (Threat-Led Penetration Testing) results hash, third-party ICT provider register hash, and incident report chain. DORA compliance is a chain of operational receipts — not a 400-page policy binder.",
    contrast: "Operational resilience frameworks pre-DORA were principle-based with narrative self-assessments. Regulators cited institutions for vague impact tolerance statements and untested recovery plans — with no mechanism to prove tests actually occurred.",
    claims: [
      "FINOF-CR: ICT risk hash + critical function list + impact tolerance bounds + TLPT results hash",
      "Third-party ICT provider register: each provider has a sub-receipt — DORA Article 28 satisfied",
      "Incident report chain: DORA major ICT incident timeline sealed into FINOF-CR with root cause hash",
    ],
    frameworks: ["EU DORA — Digital Operational Resilience Act (2025/0)", "BCBS 239 — Principles for Effective Risk Data Aggregation", "FRB SR 20-24 — Operational Resilience"],
  },
  {
    code: "FINTHD-CR", gp: "#1560", pillar: "Threat Defense" as Pillar, color: "#ef4444",
    title: "Threat Detection Receipt",
    desc: "FS-ISAC (Financial Services Information Sharing and Analysis Center) distributes threat intelligence under TLP classifications — IOC feeds, sector-specific threat advisories, and ransomware TTPs targeting financial infrastructure. FINTHD-CR binds each FS-ISAC indicator to the institution's response: the IOC hash, the TLP classification, the detection system that matched it, the match timestamp, and the containment action taken. When regulators ask whether an institution acted on a FS-ISAC advisory, FINTHD-CR is the answer — not an email thread search.",
    contrast: "FS-ISAC intelligence is received via email or TAXII feeds and entered into SIEM systems. An institution's response to a specific advisory cannot be proven without querying multiple systems and correlating timestamps — a manual process taking days.",
    claims: [
      "FINTHD-CR: IOC hash + TLP classification + FS-ISAC advisory ID + detection system match + timestamp",
      "Response chain: IOC detection → containment action → resolution — full timeline in a single receipt",
      "Sector posture: aggregate FINTHD-CR feed → real-time financial sector threat posture receipt",
    ],
    frameworks: ["FS-ISAC — Financial Services ISAC TLP taxonomy", "CISA KEV — Known Exploited Vulnerabilities", "NIST SP 800-137 — Continuous Monitoring"],
  },
  {
    code: "FINRR-CR", gp: "#1561", pillar: "Regulatory Compliance" as Pillar, color: "#3b82f6",
    title: "Regulatory Reporting Receipt",
    desc: "Bank holding companies, broker-dealers, and swap dealers file hundreds of regulatory reports — FR Y-9C (consolidated financial statements), CFTC swap data (SDR reporting), SEC FOCUS reports, and FINRA Rule 4530 incident reports — each with strict submission deadlines and data accuracy requirements. FINRR-CR seals each regulatory filing: the report type, the filing period, the submitting institution LEI, the report data hash (computed before transmission), the submission platform confirmation, and the regulator-assigned submission ID. Data restatements generate amendment receipts referencing the original FINRR-CR — the correction chain is as auditable as the original filing.",
    contrast: "Regulatory reports are submitted through regulator-specific portals. After submission, the institution has a copy of the form but no cryptographic proof that what they submitted matches what the regulator received. Restatements require manual reconciliation.",
    claims: [
      "FINRR-CR: report type + filing period + LEI + data hash (pre-submission) + regulator submission ID",
      "Amendment chain: restatement FINRR-CR references original — regulator-visible correction audit trail",
      "Deadline attestation: submission timestamp sealed — late filing defense requires breaking the chain",
    ],
    frameworks: ["SEC Rule 17a-4 — Electronic recordkeeping", "CFTC Swap Data Reporting — 17 CFR Part 45", "FR Y-9C/Y-14 — Bank Holding Company Reports"],
  },
  {
    code: "FINSD-CR", gp: "#1562", pillar: "Monetary Governance" as Pillar, color: "#10b981",
    title: "Suite Definition Compliance Receipt",
    desc: "FINSD-CR is the Guardian Posse chain-seal for the FAM-FIN family. It references all nine upstream receipts (FINFF through FINRR), confirms their sequential integrity, and produces a single verifiable declaration: this financial infrastructure posture is governed by a cryptographic chain covering FFIEC examination readiness, SWIFT CSP attestation, PCI payment data integrity, AML/SAR chains, settlement finality, model risk governance, operational resilience, threat detection, and regulatory reporting. A tier-1 bank's entire regulatory surface — in one receipt suite.",
    contrast: "Financial regulatory compliance exists across examination management platforms, GRC tools, model risk systems, AML case management, and regulator portals — none connected, none cryptographically chained, all audited separately on different cycles.",
    claims: [
      "References FINFF + FINSW + FINPD + FINAC + FINST + FINRI + FINOF + FINTHD + FINRR",
      "Sequential integrity check: each receipt's hash is parent to the next — no gaps in compliance chain",
      "Suite receipt exports for OCC/Fed/FDIC examination — single package replaces weeks of evidence gathering",
    ],
    frameworks: ["FFIEC Information Technology Examination Handbook", "OCC Bank Supervision Process — 12 CFR Part 4", "Fed / FDIC / NCUA — Coordinated examination framework"],
  },
];

// ─── UI helpers ───────────────────────────────────────────────────────────────

const pillarIcon: Record<Pillar, React.ElementType> = {
  "Monetary Governance":   Landmark,
  "Risk Intelligence":     BarChart3,
  "Regulatory Compliance": FileCheck2,
  "Threat Defense":        Shield,
};

function ChainBadge({ code, gp }: { code: string; gp: string }) {
  return (
    <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-black/40 border border-white/10 text-xs font-mono text-white/70">
      <Hash className="w-3 h-3" />
      <span>{code}</span>
      <span className="text-white/30">·</span>
      <span className="text-emerald-400">GP{gp}</span>
    </div>
  );
}

function InventionCard({ inv, idx }: { inv: typeof INVENTIONS[0]; idx: number }) {
  const [open, setOpen] = useState(false);
  const Icon = pillarIcon[inv.pillar];

  return (
    <motion.div
      initial={{ opacity: 0, y: 16 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ delay: idx * 0.05, duration: 0.35 }}
      className="rounded-2xl border border-white/10 bg-white/[0.03] overflow-hidden"
    >
      <button
        onClick={() => setOpen(o => !o)}
        className="w-full text-left p-5 flex items-start gap-4 hover:bg-white/[0.04] transition-colors"
      >
        <div className="w-10 h-10 rounded-xl flex items-center justify-center shrink-0 mt-0.5"
          style={{ backgroundColor: inv.color + "22", border: `1px solid ${inv.color}44` }}>
          <Icon className="w-5 h-5" style={{ color: inv.color }} />
        </div>
        <div className="flex-1 min-w-0">
          <div className="flex flex-wrap items-center gap-2 mb-1.5">
            <ChainBadge code={inv.code} gp={inv.gp} />
            <span className="text-xs px-2 py-0.5 rounded-full font-medium"
              style={{ backgroundColor: inv.color + "22", color: inv.color }}>
              {inv.pillar}
            </span>
          </div>
          <div className="text-sm font-semibold text-white leading-snug">{inv.title}</div>
          <div className="text-xs text-white/50 mt-1 leading-relaxed line-clamp-2">{inv.desc}</div>
        </div>
        <div className="shrink-0 mt-1">
          {open ? <ChevronUp className="w-4 h-4 text-white/30" /> : <ChevronDown className="w-4 h-4 text-white/30" />}
        </div>
      </button>

      <AnimatePresence>
        {open && (
          <motion.div
            initial={{ height: 0, opacity: 0 }}
            animate={{ height: "auto", opacity: 1 }}
            exit={{ height: 0, opacity: 0 }}
            transition={{ duration: 0.25 }}
            className="overflow-hidden"
          >
            <div className="px-5 pb-5 space-y-4 border-t border-white/[0.06] pt-4">
              <p className="text-sm text-white/70 leading-relaxed">{inv.desc}</p>

              <div className="rounded-xl p-4 bg-amber-500/8 border border-amber-500/20">
                <div className="text-xs font-semibold text-amber-400 uppercase tracking-wide mb-1.5">Problem this solves</div>
                <p className="text-xs text-white/60 leading-relaxed">{inv.contrast}</p>
              </div>

              <div>
                <div className="text-xs font-semibold text-white/40 uppercase tracking-wide mb-2">Invention Claims</div>
                <ul className="space-y-1.5">
                  {inv.claims.map((c, i) => (
                    <li key={i} className="flex items-start gap-2 text-xs text-white/65 leading-relaxed">
                      <BadgeCheck className="w-3.5 h-3.5 shrink-0 mt-0.5" style={{ color: inv.color }} />
                      {c}
                    </li>
                  ))}
                </ul>
              </div>

              <div>
                <div className="text-xs font-semibold text-white/40 uppercase tracking-wide mb-2">Regulatory Frameworks</div>
                <div className="flex flex-wrap gap-1.5">
                  {inv.frameworks.map((f, i) => (
                    <span key={i} className="text-xs px-2.5 py-1 rounded-full bg-white/[0.06] text-white/50 border border-white/[0.08]">{f}</span>
                  ))}
                </div>
              </div>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </motion.div>
  );
}

// ─── Chain status ─────────────────────────────────────────────────────────────

function ChainStatus() {
  const [tick, setTick] = useState(0);
  useEffect(() => { const t = setInterval(() => setTick(n => n + 1), 3800); return () => clearInterval(t); }, []);

  const phases = [
    { label: "FFIEC Assessment", code: "FINFF-CR", color: "#3b82f6" },
    { label: "SWIFT Attestation", code: "FINSW-CR", color: "#10b981" },
    { label: "PCI CHD Chain", code: "FINPD-CR", color: "#3b82f6" },
    { label: "AML/SAR Chain", code: "FINAC-CR", color: "#ef4444" },
    { label: "Settlement Finality", code: "FINST-CR", color: "#10b981" },
    { label: "Model Governance", code: "FINRI-CR", color: "#f59e0b" },
    { label: "DORA Resilience", code: "FINOF-CR", color: "#3b82f6" },
    { label: "Threat Detection", code: "FINTHD-CR", color: "#ef4444" },
    { label: "Reg Reporting", code: "FINRR-CR", color: "#3b82f6" },
    { label: "Suite Sealed", code: "FINSD-CR", color: "#10b981" },
  ];

  const active = tick % phases.length;

  return (
    <div className="rounded-2xl border border-white/10 bg-white/[0.03] p-5">
      <div className="flex items-center justify-between mb-4">
        <div className="flex items-center gap-2">
          <Activity className="w-4 h-4 text-emerald-400" />
          <span className="text-sm font-semibold text-white">Compliance Chain</span>
        </div>
        <div className="flex items-center gap-1.5 text-xs text-emerald-400">
          <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-pulse" />
          GP Chain Active
        </div>
      </div>

      <div className="grid grid-cols-2 gap-2">
        {phases.map((p, i) => (
          <div key={p.code}
            className={`flex items-center gap-2 p-2.5 rounded-lg border transition-all duration-500 ${i === active ? "border-white/20 bg-white/[0.07]" : "border-white/[0.06] bg-transparent"}`}>
            <div className="w-2 h-2 rounded-full shrink-0" style={{ backgroundColor: i <= active ? p.color : "#ffffff22" }} />
            <div className="flex-1 min-w-0">
              <div className="text-xs font-medium text-white/80 truncate">{p.label}</div>
              <div className="text-xs text-white/30 font-mono">{p.code}</div>
            </div>
            {i < active && <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400 shrink-0" />}
            {i === active && <RefreshCw className="w-3.5 h-3.5 text-white/50 animate-spin shrink-0" />}
          </div>
        ))}
      </div>
    </div>
  );
}

// ─── Pillar summary ────────────────────────────────────────────────────────────

function PillarCard({ pillar, count }: { pillar: Pillar; count: number }) {
  const Icon = pillarIcon[pillar];
  const color = PILLAR_COLORS[pillar];
  return (
    <div className="rounded-xl p-4 border border-white/[0.08]" style={{ backgroundColor: color + "0d" }}>
      <div className="flex items-center gap-2.5 mb-2">
        <div className="w-8 h-8 rounded-lg flex items-center justify-center" style={{ backgroundColor: color + "22" }}>
          <Icon className="w-4 h-4" style={{ color }} />
        </div>
        <span className="text-sm font-semibold text-white">{pillar}</span>
      </div>
      <div className="text-xs text-white/50">{count} GP receipt{count > 1 ? "s" : ""}</div>
      <div className="mt-2 h-1 rounded-full bg-white/10 overflow-hidden">
        <div className="h-full rounded-full" style={{ backgroundColor: color, width: `${(count / 5) * 100}%` }} />
      </div>
    </div>
  );
}

// ─── Main page ─────────────────────────────────────────────────────────────────

export default function FinancialInfrastructure() {
  const [filter, setFilter] = useState<Pillar | "All">("All");

  const filtered = filter === "All" ? INVENTIONS : INVENTIONS.filter(i => i.pillar === filter);
  const counts = PILLARS.reduce((acc, p) => ({ ...acc, [p]: INVENTIONS.filter(i => i.pillar === p).length }), {} as Record<Pillar, number>);

  return (
    <div className="min-h-screen bg-[#0a0f1a] text-white">
      {/* Header */}
      <div className="border-b border-white/[0.06] bg-gradient-to-r from-emerald-500/8 via-blue-500/5 to-transparent">
        <div className="max-w-6xl mx-auto px-6 py-10">
          <div className="flex items-start justify-between gap-6 flex-wrap">
            <div>
              <div className="flex items-center gap-2.5 mb-3">
                <div className="w-10 h-10 rounded-xl bg-emerald-500/20 border border-emerald-500/30 flex items-center justify-center">
                  <Landmark className="w-5 h-5 text-emerald-400" />
                </div>
                <div>
                  <div className="text-xs font-mono text-white/40 uppercase tracking-widest">FAM-FIN · GP-#1553–#1562</div>
                  <div className="text-xs text-emerald-400 font-medium">Financial Infrastructure Sovereignty</div>
                </div>
              </div>
              <h1 className="text-3xl font-bold text-white tracking-tight mb-2">
                FFIEC + SWIFT<span className="text-emerald-400"> Sovereignty Chain</span>
              </h1>
              <p className="text-white/55 max-w-xl leading-relaxed text-sm">
                Every FFIEC assessment, SWIFT CSP attestation, PCI CHD flow, AML/SAR chain, settlement,
                model governance decision, DORA resilience test, threat response, and regulatory filing —
                cryptographically receipted and chain-sealed. The global financial system, with proof.
              </p>
            </div>
            <div className="flex flex-col items-end gap-2 shrink-0">
              <div className="text-xs text-white/30 font-mono">10 GP Receipts · FFIEC + SWIFT</div>
              <div className="flex flex-wrap gap-1.5 justify-end">
                {["FFIEC", "SWIFT CSP", "PCI DSS 4.0", "DORA", "FS-ISAC"].map(t => (
                  <span key={t} className="text-xs px-2.5 py-1 rounded-full bg-white/[0.06] text-white/45 border border-white/[0.08]">{t}</span>
                ))}
              </div>
            </div>
          </div>

          {/* Pillar summary */}
          <div className="grid grid-cols-2 md:grid-cols-4 gap-3 mt-8">
            {PILLARS.map(p => <PillarCard key={p} pillar={p} count={counts[p]} />)}
          </div>
        </div>
      </div>

      <div className="max-w-6xl mx-auto px-6 py-8 grid grid-cols-1 lg:grid-cols-3 gap-8">
        {/* Left: inventions */}
        <div className="lg:col-span-2 space-y-5">
          {/* Filter */}
          <div className="flex flex-wrap gap-2">
            {(["All", ...PILLARS] as const).map(p => (
              <button key={p} onClick={() => setFilter(p)}
                className={`text-xs px-3.5 py-1.5 rounded-full font-medium transition-colors ${filter === p ? "bg-white/15 text-white" : "bg-white/[0.05] text-white/45 hover:bg-white/[0.08] hover:text-white/70"}`}
                style={filter === p && p !== "All" ? { backgroundColor: PILLAR_COLORS[p] + "33", color: PILLAR_COLORS[p] } : {}}>
                {p} {p !== "All" ? `(${counts[p as Pillar]})` : `(${INVENTIONS.length})`}
              </button>
            ))}
          </div>

          {/* Cards */}
          <div className="space-y-3">
            {filtered.map((inv, idx) => <InventionCard key={inv.code} inv={inv} idx={idx} />)}
          </div>
        </div>

        {/* Right: chain status + meta */}
        <div className="space-y-5">
          <ChainStatus />

          {/* Stats */}
          <div className="grid grid-cols-2 gap-3">
            {[
              { label: "GP Receipts", value: "10", icon: FileCheck2, color: "#10b981" },
              { label: "Regulators Covered", value: "8+", icon: Building2, color: "#3b82f6" },
              { label: "Frameworks", value: "14+", icon: ShieldCheck, color: "#f59e0b" },
              { label: "Chain Depth", value: "∞", icon: Layers, color: "#a78bfa" },
            ].map(s => (
              <div key={s.label} className="rounded-xl p-3.5 border border-white/[0.08] bg-white/[0.02]">
                <s.icon className="w-4 h-4 mb-2" style={{ color: s.color }} />
                <div className="text-lg font-bold text-white">{s.value}</div>
                <div className="text-xs text-white/40">{s.label}</div>
              </div>
            ))}
          </div>

          {/* Institution tiers */}
          <div className="rounded-2xl border border-white/10 bg-white/[0.03] p-5">
            <div className="text-xs font-semibold text-white/40 uppercase tracking-wide mb-3">Institution Tiers</div>
            {[
              { type: "Community Bank", desc: "FFIEC CAT + BSA/AML + PCI DSS", color: "#10b981" },
              { type: "Regional Bank", desc: "+ SWIFT CSP + Model Risk SR 11-7", color: "#3b82f6" },
              { type: "Large Bank / SIFI", desc: "+ DORA + BCBS 239 + Fedwire RTGS", color: "#f59e0b" },
              { type: "Tier-1 / G-SIB", desc: "Full FAM-FIN suite — all 10 receipts", color: "#ef4444" },
            ].map(s => (
              <div key={s.type} className="flex items-start gap-3 py-2.5 border-b border-white/[0.05] last:border-0">
                <div className="w-2 h-2 rounded-full shrink-0 mt-1.5" style={{ backgroundColor: s.color }} />
                <div>
                  <div className="text-xs font-semibold text-white/80">{s.type}</div>
                  <div className="text-xs text-white/40">{s.desc}</div>
                </div>
              </div>
            ))}
          </div>

          {/* Systemic importance note */}
          <div className="rounded-2xl border border-emerald-500/20 bg-emerald-500/5 p-5">
            <div className="flex items-center gap-2 mb-2">
              <Globe className="w-4 h-4 text-emerald-400" />
              <span className="text-xs font-semibold text-emerald-400 uppercase tracking-wide">Systemic Importance</span>
            </div>
            <p className="text-xs text-white/55 leading-relaxed">
              The top 30 G-SIBs process over $5 trillion in payments daily. A cryptographic compliance chain across
              FFIEC, SWIFT CSP, PCI, AML, and DORA reduces the regulatory surface from thousands of scattered evidence
              artifacts to a single verifiable GP receipt suite — auditable by any regulator, globally.
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}
