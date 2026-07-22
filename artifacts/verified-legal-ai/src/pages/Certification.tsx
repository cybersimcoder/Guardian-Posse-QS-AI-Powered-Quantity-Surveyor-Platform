import { useEffect } from "react";
import {
  ShieldCheck,
  FileText,
  ScrollText,
  Layers,
  Hash,
  Scale,
  BookOpen,
  Shield,
  ArrowRight,
  CheckCircle2,
  AlertCircle,
  Clock,
  Link2,
  Network,
} from "lucide-react";
import Header from "@/components/Header";
import Footer from "@/components/Footer";
import { Link } from "wouter";

// ── Regulatory framework table ─────────────────────────────────────────────

interface RegulatoryRow {
  framework: string;
  ruleId: string;
  requirement: string;
  evidence: string;
  artifact: string;
  status: "per-run" | "static" | "firm-obligation";
}

const REGULATORY_ROWS: RegulatoryRow[] = [
  {
    framework: "ABA Model Rules",
    ruleId: "1.1",
    requirement: "Technology competence",
    evidence: "Engine methodology publicly documented: model, prompt versions, calibration parameters, threshold contract — all committed and auditable.",
    artifact: "audit.engineVersion / audit.thresholdContract",
    status: "static",
  },
  {
    framework: "ABA Model Rules",
    ruleId: "1.6",
    requirement: "Confidentiality",
    evidence: "No query content retained beyond hashed audit record. inputHash pins the query without storing it.",
    artifact: "audit.inputHash",
    status: "per-run",
  },
  {
    framework: "ABA Model Rules",
    ruleId: "3.3",
    requirement: "Candor toward tribunal",
    evidence: "Each citation HMAC-bound to corpus document via LCRA chain (Invention #07). Grounded count / total surfaced in audit record.",
    artifact: "audit.groundedCitationCount / audit.lcraChain",
    status: "per-run",
  },
  {
    framework: "ABA Model Rules",
    ruleId: "5.3",
    requirement: "Supervising AI",
    evidence: "Full audit trail (runId, inputHash, outputHash) enables retrospective review. Attorney supervision is required — system provides the record, not the judgment.",
    artifact: "audit.runId / audit.inputHash / audit.outputHash",
    status: "firm-obligation",
  },
  {
    framework: "ABA Formal Opinion 512 (2024)",
    ruleId: "FO-512",
    requirement: "GenAI supervision & documentation",
    evidence: "Deterministic config pinned by inputHash. Every run is replay-stable. Attorney can produce a complete process description from the audit record.",
    artifact: "audit.runId / audit.engineVersion / audit.inputHash",
    status: "per-run",
  },
  {
    framework: "NIST AI RMF 1.0",
    ruleId: "MAP",
    requirement: "Context, purpose, risk identification",
    evidence: "Jurisdiction explicit. System scope stated (general law, not legal advice). Abstain verdict surfaces uncertainty boundary.",
    artifact: "result.jurisdiction / result.verdict / result.caveats",
    status: "per-run",
  },
  {
    framework: "NIST AI RMF 1.0",
    ruleId: "MEASURE",
    requirement: "AI risk analysis & confidence evaluation",
    evidence: "Platt-calibrated confidence with formally proved bounds (Inventions #08, #09). Raw vs. calibrated separated. 4 independent agents including adversarial reviewer.",
    artifact: "audit.rawConfidence / audit.calibratedConfidence / agents",
    status: "per-run",
  },
  {
    framework: "NIST AI RMF 1.0",
    ruleId: "MANAGE",
    requirement: "Conservative fail-safe behavior",
    evidence: "CAL3 theorem (Isabelle/HOL, no sorry): confidence caps only lower, never raise. Formally proved monotone property — Patent application filed 2026-06-22 (Invention #08).",
    artifact: "audit.thresholds / result.verdict",
    status: "per-run",
  },
  {
    framework: "NIST AI RMF 1.0",
    ruleId: "GOVERN",
    requirement: "Organizational policies & accountability",
    evidence: "Technical governance evidenced by versioned engine + committed threshold contract. Organizational governance (AI use policy, training, disclosure) is the firm's obligation.",
    artifact: "audit.engineVersion / audit.promptVersions",
    status: "firm-obligation",
  },
  {
    framework: "EU AI Act (2024/1689)",
    ruleId: "Art. 13",
    requirement: "Transparency",
    evidence: "Machine-readable audit record per run: run ID, input/output hashes, agent verdicts, LCRA chain. All fields structured for downstream compliance tooling.",
    artifact: "audit.* / result.agents / audit.lcraChain",
    status: "per-run",
  },
  {
    framework: "EU AI Act (2024/1689)",
    ruleId: "Art. 14",
    requirement: "Human oversight",
    evidence: "Output labeled demonstration-only; no auto-filing. Audit record enables supervising attorney to review, correct, or reject before use.",
    artifact: "result.verdict / result.caveats",
    status: "firm-obligation",
  },
];

// ── Formal proof registry ──────────────────────────────────────────────────

interface ProofEntry {
  inventionRef: string;
  theorem: string;
  file: string;
  claim: string;
  sorryFree: boolean;
}

const FORMAL_PROOFS: ProofEntry[] = [
  {
    inventionRef: "#07",
    theorem: "LCRA_monotone / LCRA_chain_integrity",
    file: "formal/LegalVerify/LCRA_Properties.thy",
    claim: "Citation Round-Trip Attestation — HMAC chain is monotone; insertion or reorder detectable.",
    sorryFree: true,
  },
  {
    inventionRef: "#08",
    theorem: "CAL3 (calibration_monotone / caps_only_lower)",
    file: "formal/Calibration_Properties.thy",
    claim: "Platt calibration + confidence caps: calibrated output is monotone; caps never raise raw score.",
    sorryFree: true,
  },
  {
    inventionRef: "#09",
    theorem: "domain_agnostic_certification (9 parent lemmas)",
    file: "formal/LegalVerify/Calibration_Certification.thy",
    claim: "Domain-agnostic: calibration correctness holds for any classification task with bounded output.",
    sorryFree: true,
  },
  {
    inventionRef: "#11",
    theorem: "bundle_root_inj / cert_disclosure_sound / chain_reorder_detectable",
    file: "formal/LegalVerify/Compliance_Bundle_Properties.thy",
    claim: "Compliance-bundle binding, selective-disclosure soundness, and chain reorder detection — under an explicit collision-resistance hypothesis.",
    sorryFree: true,
  },
  {
    inventionRef: "#12",
    theorem: "case_binding / seed_binding (acc_inj)",
    file: "formal/LegalVerify/Assurance_Case_Properties.thy",
    claim: "Assurance-case fold is injective in both the argument-node sequence and the bound bundle root — editing any node, or rebinding to a different bundle, changes the case root — under the same collision-resistance hypothesis.",
    sorryFree: true,
  },
];

// ── Bundle items ──────────────────────────────────────────────────────────

interface BundleItem {
  icon: React.ReactNode;
  title: string;
  description: string;
  badge: string;
  badgeColor: string;
}

const BUNDLE_ITEMS: BundleItem[] = [
  {
    icon: <Hash className="w-5 h-5" />,
    title: "Signed audit receipt",
    description: "Run ID, input hash (SHA-256 of question + jurisdiction + engine config), output hash (SHA-256 of verdict + answer + citations). Tamper-evident — any change to the result invalidates the hash.",
    badge: "Per run",
    badgeColor: "bg-primary/10 text-primary",
  },
  {
    icon: <Link2 className="w-5 h-5" />,
    title: "LCRA citation attestation chain",
    description: "Each corpus-grounded citation HMAC-bound to its knowledgebase document. Chain detects citation substitution, reordering, and corpus drift. Patent application filed 2026-06-22 (Invention #07).",
    badge: "Per run · #07",
    badgeColor: "bg-amber-500/10 text-amber-700",
  },
  {
    icon: <Shield className="w-5 h-5" />,
    title: "Formally proved confidence certificate",
    description: "Platt-calibrated confidence with Isabelle/HOL-proved bounds: calibrated output ∈ (0,1) and monotone; caps only lower, never raise. Machine-verifiable proofs (Inventions #08, #09).",
    badge: "Per run · #08 #09",
    badgeColor: "bg-amber-500/10 text-amber-700",
  },
  {
    icon: <Scale className="w-5 h-5" />,
    title: "Regulatory evidence annotations",
    description: "ABA Model Rules (1.1, 1.6, 3.3, 5.3), ABA FO-512 (2024), NIST AI RMF 1.0 (GOVERN/MAP/MEASURE/MANAGE), EU AI Act Art. 13 & 14 — each mapped to the specific run artifact that evidences it.",
    badge: "Per run",
    badgeColor: "bg-sky-500/10 text-sky-700",
  },
  {
    icon: <FileText className="w-5 h-5" />,
    title: "OSCAL component definition (CMMC / NIST 800-171)",
    description: "Machine-readable NIST OSCAL component definition covering 14 NIST SP 800-171 control families. Plugs into your System Security Plan and C3PAO assessment process.",
    badge: "Static · live regen",
    badgeColor: "bg-emerald-500/10 text-emerald-700",
  },
  {
    icon: <Layers className="w-5 h-5" />,
    title: "Verifiable compliance bundle",
    description: "All six artifacts above bound into one domain-separated Merkle root, with selective-disclosure proofs for the two non-privileged leaves (confidence cert + regulatory map) and a per-run transparency chain. Verify any disclosable leaf against the root without seeing the privileged ones. Merkle trees and hash chains are classical — the novelty is the combination. Patent application filed 2026-07-07 (Invention #11).",
    badge: "Per run · #11",
    badgeColor: "bg-amber-500/10 text-amber-700",
  },
  {
    icon: <Network className="w-5 h-5" />,
    title: "ARCOS-methodology-aligned assurance case",
    description: "A per-run claim → argument → evidence graph (GSN/SACM-aligned notation) over the artifacts above. Each node is grounded in a sorry-free Isabelle/HOL theorem (proved), a cryptographic artifact this run produced (attested), or an authored process claim (self-asserted); the whole argument folds into one digest bound to the compliance-bundle root. Exportable as GSN or SACM JSON and re-verifiable in the browser. ARCOS-methodology-aligned and GSN/SACM-aligned (notation only) — NOT an ARCOS certification or a SACM/GSN conformance certification. Patent application filed 2026-07-07 (Invention #12).",
    badge: "Per run · #12",
    badgeColor: "bg-amber-500/10 text-amber-700",
  },
  {
    icon: <Layers className="w-5 h-5" />,
    title: "Isabelle/HOL theorem build logs",
    description: "Five sorry-free .thy files covering LCRA integrity, calibration monotonicity, domain-agnostic certification, compliance-bundle binding + selective-disclosure soundness, and assurance-case fold binding. Checkable by any standard Isabelle/HOL installation.",
    badge: "Static · 5 theorems",
    badgeColor: "bg-purple-500/10 text-purple-700",
  },
];

// ── Status badge ──────────────────────────────────────────────────────────

function StatusBadge({ status }: { status: RegulatoryRow["status"] }) {
  if (status === "per-run") {
    return (
      <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 border border-emerald-200 px-2 py-0.5 text-[10px] font-medium text-emerald-700">
        <CheckCircle2 className="w-2.5 h-2.5" /> Per run
      </span>
    );
  }
  if (status === "static") {
    return (
      <span className="inline-flex items-center gap-1 rounded-full bg-sky-50 border border-sky-200 px-2 py-0.5 text-[10px] font-medium text-sky-700">
        <FileText className="w-2.5 h-2.5" /> Committed artifact
      </span>
    );
  }
  return (
    <span className="inline-flex items-center gap-1 rounded-full bg-amber-50 border border-amber-200 px-2 py-0.5 text-[10px] font-medium text-amber-700">
      <AlertCircle className="w-2.5 h-2.5" /> Firm obligation
    </span>
  );
}

export default function Certification() {
  useEffect(() => {
    document.title = "Certification Package | Verified Legal AI";
  }, []);

  return (
    <div className="min-h-screen flex flex-col bg-background selection:bg-primary selection:text-primary-foreground">
      <Header />
      <main className="flex-1 w-full max-w-4xl mx-auto px-4 sm:px-6 py-16 space-y-16">

        {/* Header */}
        <section className="space-y-4">
          <div className="inline-flex items-center gap-2 rounded-full border border-border bg-muted px-3 py-1 text-xs text-muted-foreground">
            <ShieldCheck className="w-3.5 h-3.5" />
            Certification Package — what you get with every deployment
          </div>
          <h1 className="font-serif text-3xl sm:text-4xl text-foreground leading-tight">
            Machine-readable compliance artifacts,<br className="hidden sm:block" />
            <span className="text-primary"> baked into every run.</span>
          </h1>
          <p className="text-muted-foreground text-lg leading-relaxed max-w-2xl">
            The RTOS model applied to legal AI: you do not just get an answer — you get a signed,
            formally proved compliance bundle that plugs directly into your firm's legal AI
            governance framework and your organization's ATO/C3PAO process.
          </p>
          <p className="text-sm text-muted-foreground/80 leading-relaxed max-w-2xl border-l-2 border-border pl-4">
            Just as VxWorks ships with DO-178C certification artifacts that cut an avionics vendor's
            certification timeline, every Verified Legal AI deployment ships with its own regulatory
            evidence bundle — pre-mapped to the specific audit records produced by each live run.
          </p>
        </section>

        {/* What's in the bundle */}
        <section className="space-y-6">
          <h2 className="font-serif text-xl text-foreground">What's in the bundle</h2>
          <div className="grid gap-4 sm:grid-cols-2">
            {BUNDLE_ITEMS.map((item) => (
              <div
                key={item.title}
                className="rounded-xl border border-border bg-card p-5 space-y-3"
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="flex items-center gap-2.5 text-foreground">
                    {item.icon}
                    <span className="font-medium text-sm">{item.title}</span>
                  </div>
                  <span className={`shrink-0 rounded-full px-2 py-0.5 text-[10px] font-medium ${item.badgeColor}`}>
                    {item.badge}
                  </span>
                </div>
                <p className="text-xs text-muted-foreground leading-relaxed">{item.description}</p>
              </div>
            ))}
          </div>
        </section>

        {/* Regulatory evidence map */}
        <section className="space-y-6">
          <div className="space-y-2">
            <h2 className="font-serif text-xl text-foreground">Regulatory evidence map</h2>
            <p className="text-sm text-muted-foreground leading-relaxed">
              Every requirement is annotated with the specific run artifact that evidences it.
              "Per run" means a fresh machine-readable record is produced each time the engine runs.
              "Firm obligation" means the technical control exists but an attorney-level judgment is
              required — no software discharges a professional ethics rule.
            </p>
          </div>
          <div className="overflow-x-auto rounded-xl border border-border">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-border bg-muted/50">
                  <th className="text-left px-4 py-3 text-xs font-medium text-muted-foreground uppercase tracking-wide">Framework</th>
                  <th className="text-left px-4 py-3 text-xs font-medium text-muted-foreground uppercase tracking-wide">Rule</th>
                  <th className="text-left px-4 py-3 text-xs font-medium text-muted-foreground uppercase tracking-wide hidden md:table-cell">Requirement</th>
                  <th className="text-left px-4 py-3 text-xs font-medium text-muted-foreground uppercase tracking-wide">Evidence type</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {REGULATORY_ROWS.map((row) => (
                  <tr key={`${row.framework}-${row.ruleId}`} className="hover:bg-muted/30 transition-colors">
                    <td className="px-4 py-3 text-xs text-muted-foreground whitespace-nowrap">{row.framework}</td>
                    <td className="px-4 py-3">
                      <span className="font-mono text-xs font-medium text-foreground">{row.ruleId}</span>
                      <p className="text-[10px] text-muted-foreground mt-0.5 md:hidden">{row.requirement}</p>
                    </td>
                    <td className="px-4 py-3 text-xs text-muted-foreground hidden md:table-cell max-w-xs">{row.requirement}</td>
                    <td className="px-4 py-3">
                      <StatusBadge status={row.status} />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <p className="text-[11px] text-muted-foreground/70">
            Run the demo to generate a live regulatory evidence bundle — each item annotated with the
            specific hash, count, or chain from your run.
          </p>
        </section>

        {/* Nucleus Governance Chain bridge */}
        <section className="space-y-5">
          <div className="space-y-2">
            <h2 className="font-serif text-xl text-foreground flex items-center gap-2">
              <Network className="w-5 h-5 text-violet-500" />
              Nucleus Governance Chain
            </h2>
            <p className="text-sm text-muted-foreground leading-relaxed">
              Every bundle artifact produced by this engine feeds one or more Nucleus bridge family receipts — binding the legal AI's governance posture into the same tamper-evident chain that covers nuclear cyber, OT, drone, and cross-domain operations. Each receipt is GP patent-pending (GP-#465–#504).
            </p>
          </div>
          <div className="grid gap-4 sm:grid-cols-2">
            {[
              {
                code: "FAM-AG2", receipt: "AGGR-CR", gp: "GP-#481–#484",
                link: "/guardianposse-grid/nucleus-ai-gov-chain",
                cls: "border-violet-200/60 bg-violet-50/30",
                tagCls: "bg-violet-100 text-violet-700 border-violet-300",
                title: "AI Governance Chain",
                desc: "LECR (engine config) + AQIR (agent quorum gate) are the primary inputs to AGGR-CR — sealing which model, which prompt version, and which quorum configuration governed each legal verification run. Every run is an AI inference governance record.",
                artifacts: ["LECR — engine config seal", "AQIR — quorum gate seal"],
              },
              {
                code: "FAM-FC", receipt: "FCGR-CR", gp: "GP-#465–#472",
                link: "/guardianposse-grid/nucleus-full-chain-core",
                cls: "border-cyan-200/60 bg-cyan-50/30",
                tagCls: "bg-cyan-100 text-cyan-700 border-cyan-300",
                title: "Full Chain Audit",
                desc: "The per-run audit record (runId, inputHash, outputHash, LCRA chain, compliance bundle Merkle root) maps directly to AU-domain CMMC L2 practices. FCGR-CR seals the full audit trail — the signed audit receipt is the primary FCGR-CR posture input.",
                artifacts: ["Signed audit receipt", "LCRA citation chain"],
              },
              {
                code: "FAM-CC2", receipt: "CCGR-CR", gp: "GP-#473–#476",
                link: "/guardianposse-grid/nucleus-change-control",
                cls: "border-blue-200/60 bg-blue-50/30",
                tagCls: "bg-blue-100 text-blue-700 border-blue-300",
                title: "Change Control",
                desc: "LECR binds the engine version and prompt version at deployment — any engine update produces a new LECR, creating an authorized change record. CCGR-CR seals these engine change governance events, driving CM-domain CMMC L2 practice coverage.",
                artifacts: ["LECR — engine version seal", "RCFR — corpus version seal"],
              },
              {
                code: "FAM-IM", receipt: "IMGR-CR", gp: "GP-#477–#480",
                link: "/guardianposse-grid/nucleus-incident-mgmt",
                cls: "border-orange-200/60 bg-orange-50/30",
                tagCls: "bg-orange-100 text-orange-700 border-orange-300",
                title: "Incident Response",
                desc: "An abstain verdict, calibration-drift detection, or corpus freshness failure is a compliance incident. IMGR-CR seals detection (RCFR corpus-version mismatch), deviation severity (CVSS-equivalent confidence gap), and resolution verification.",
                artifacts: ["Abstain verdict record", "RCFR corpus drift signal"],
              },
            ].map(f => (
              <a key={f.code} href={f.link} target="_blank" rel="noopener noreferrer"
                className={`block rounded-xl border p-5 space-y-3 hover:opacity-90 transition-opacity ${f.cls}`}>
                <div className="flex items-start justify-between gap-2">
                  <span className={`inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[10px] font-medium font-mono ${f.tagCls}`}>
                    {f.code} · {f.receipt}
                  </span>
                  <span className="text-[9px] font-mono text-muted-foreground/60">{f.gp}</span>
                </div>
                <div className="font-medium text-sm text-foreground">{f.title}</div>
                <p className="text-xs text-muted-foreground leading-relaxed">{f.desc}</p>
                <div className="flex flex-wrap gap-1">
                  {f.artifacts.map(a => (
                    <span key={a} className="text-[9px] font-mono border border-border/60 rounded px-1.5 py-0.5 text-muted-foreground bg-background/60">{a}</span>
                  ))}
                </div>
              </a>
            ))}
          </div>
          <p className="text-[11px] text-muted-foreground/70 border-l-2 border-border pl-3">
            All four families chain under FAM-XD · XDSD-CR (GP-#504), the Cross-Domain Sovereignty annual submission root.{" "}
            <a href="/guardianposse-grid/governance-spine" className="text-primary hover:underline">
              View Governance Spine →
            </a>
          </p>
        </section>

        {/* Formal proofs */}
        <section className="space-y-6">
          <div className="space-y-2">
            <h2 className="font-serif text-xl text-foreground flex items-center gap-2">
              <Shield className="w-5 h-5 text-amber-600" />
              Formally proved properties
            </h2>
            <p className="text-sm text-muted-foreground leading-relaxed">
              Five Isabelle/HOL theorem files — all sorry-free. Machine-checkable by any standard
              Isabelle/HOL installation. All seven inventions (#07, #08, #09, #11, #12 + #04, #13) filed
              2026-07-07 as non-provisional utility applications — each backed by a live production implementation.
            </p>
          </div>
          <div className="space-y-3">
            {FORMAL_PROOFS.map((proof) => (
              <div
                key={proof.inventionRef}
                className="rounded-xl border border-amber-200/60 bg-amber-50/30 p-5 space-y-2"
              >
                <div className="flex items-start justify-between gap-3 flex-wrap">
                  <div className="flex items-center gap-2">
                    <span className="inline-flex items-center gap-1 rounded-full border border-amber-300 bg-amber-50 px-2 py-0.5 text-[10px] font-medium text-amber-700 font-mono">
                      <Shield className="w-2.5 h-2.5" /> Invention {proof.inventionRef}
                    </span>
                    <span className="font-mono text-xs text-foreground font-medium">{proof.theorem}</span>
                  </div>
                  <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 border border-emerald-200 px-2 py-0.5 text-[10px] font-medium text-emerald-700">
                    <CheckCircle2 className="w-2.5 h-2.5" /> Sorry-free
                  </span>
                </div>
                <p className="text-xs text-muted-foreground leading-relaxed">{proof.claim}</p>
                <p className="font-mono text-[10px] text-muted-foreground/60">{proof.file}</p>
              </div>
            ))}
          </div>
        </section>

        {/* OSCAL */}
        <section className="space-y-4 rounded-xl border border-border bg-card p-6">
          <div className="flex items-start gap-3">
            <FileText className="w-5 h-5 text-emerald-600 shrink-0 mt-0.5" />
            <div className="space-y-2">
              <h3 className="font-medium text-foreground">OSCAL Component Definition — CMMC 2.0 / NIST SP 800-171</h3>
              <p className="text-sm text-muted-foreground leading-relaxed">
                A machine-readable NIST OSCAL component-definition (v1.1.2) covering 14 NIST SP 800-171
                Rev 2 control families. Generated directly from the same shared readiness model that
                drives the compliance dashboard — the JSON can never drift from the on-screen posture.
              </p>
              <div className="rounded-lg border border-border bg-background p-3 text-[11px] font-mono text-muted-foreground space-y-1">
                <p>Model: component-definition · OSCAL v1.1.2</p>
                <p>Scope: NIST SP 800-171 Rev 2 · self-asserted family-level</p>
                <p>Honesty: L4 (C3PAO Validated) is never set — L4 requires independent assessment</p>
                <p>Output: /oscal/atombeam-cmmc-oscal.json · regenerated on every readiness change</p>
              </div>
              <a
                href="/guardianposse-grid/oscal/atombeam-cmmc-oscal.json"
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1.5 text-xs text-primary hover:text-primary/80 transition-colors"
              >
                View live OSCAL JSON <ArrowRight className="w-3 h-3" />
              </a>
            </div>
          </div>
        </section>

        {/* CTA */}
        <section className="rounded-2xl border border-primary/20 bg-primary/5 p-8 text-center space-y-4">
          <h2 className="font-serif text-2xl text-foreground">
            See the bundle generated live
          </h2>
          <p className="text-muted-foreground text-sm max-w-lg mx-auto leading-relaxed">
            Run a verification in the demo workspace. The audit record,
            LCRA chain, calibrated confidence, and full regulatory evidence
            bundle are produced in real time — inspect every field.
          </p>
          <div className="flex items-center justify-center gap-3 flex-wrap">
            <Link
              to="/demo"
              className="inline-flex items-center gap-2 rounded-lg bg-primary px-5 py-2.5 text-sm font-medium text-primary-foreground hover:bg-primary/90 transition-colors"
            >
              Open verification workspace <ArrowRight className="w-4 h-4" />
            </Link>
            <a
              href="/verified-legal-ai/process"
              className="inline-flex items-center gap-1.5 text-sm text-muted-foreground hover:text-foreground transition-colors"
            >
              <BookOpen className="w-4 h-4" /> How verification works
            </a>
          </div>
        </section>

        <p className="text-[11px] text-muted-foreground text-center border-t border-border pt-4">
          Patent applications filed with the USPTO on 2026-06-22; awaiting filing receipts and
          application number assignment. OSCAL export is self-asserted and family-level — not a
          C3PAO assessment. Formal proofs are sorry-free Isabelle/HOL theorems; they do not
          constitute NIST validation.
        </p>
      </main>
      <Footer />
    </div>
  );
}
