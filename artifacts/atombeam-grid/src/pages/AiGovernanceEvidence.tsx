/**
 * /ai-governance-evidence — FAM-AG: AI Governance Evidence Family
 * Guardian Posse, LLC · GP-#222–#225
 */

import { useState } from "react";
import { Link } from "wouter";
import {
  Brain, ShieldCheck, CheckCircle2, XCircle, ChevronDown, ChevronRight,
  AlertTriangle, FileText, Lock, Scale,
} from "lucide-react";
import {
  issueMiaReceipt, issueIarReceipt, issueAclReceipt, issueRdpReceipt,
  type MiaReceipt, type IarReceipt, type AclReceipt, type RdpReceipt,
} from "@/lib/pcmAiGovernance";
import { AIGovAmbient } from "@/components/AIGovAmbient";
import { GpAiBrandBar } from "@/components/GpAiBrandBar";

// ─── Theorem badge ─────────────────────────────────────────────────────────

function ThBadge({ id, verdict, note }: { id: string; verdict: "PASS" | "FAIL"; note: string }) {
  return (
    <div className={`flex items-start gap-2 py-1 px-2 rounded text-[10px] font-mono ${verdict === "PASS" ? "bg-primary/10 text-primary" : "bg-red-500/10 text-red-400"}`}>
      {verdict === "PASS" ? <CheckCircle2 className="w-3 h-3 mt-0.5 shrink-0" /> : <XCircle className="w-3 h-3 mt-0.5 shrink-0" />}
      <span><span className="font-bold">{id}</span> — {note}</span>
    </div>
  );
}

function ReceiptCard({ label, tag, flagged, children }: { label: string; tag: string; flagged?: boolean; children: React.ReactNode }) {
  const [open, setOpen] = useState(false);
  return (
    <div className={`border rounded ${flagged ? "border-red-500/40 bg-red-500/5" : "border-border bg-background/60"}`}>
      <button onClick={() => setOpen(o => !o)} className="w-full flex items-center justify-between px-4 py-3 text-left hover:bg-primary/5 transition-colors">
        <div className="flex items-center gap-3">
          {flagged ? <AlertTriangle className="w-4 h-4 text-red-400 shrink-0" /> : <CheckCircle2 className="w-4 h-4 text-primary shrink-0" />}
          <span className="text-sm font-mono uppercase tracking-widest text-foreground">{label}</span>
          {flagged && <span className="text-[10px] font-mono border border-red-500/40 text-red-400 bg-red-500/10 rounded px-1.5 py-0.5">FLAGGED</span>}
        </div>
        <div className="flex items-center gap-3">
          <span className="text-[10px] font-mono text-primary truncate max-w-[140px]">{tag}</span>
          {open ? <ChevronDown className="w-4 h-4 text-muted-foreground" /> : <ChevronRight className="w-4 h-4 text-muted-foreground" />}
        </div>
      </button>
      {open && <div className="px-4 pb-4 space-y-1.5 border-t border-border/60 pt-3">{children}</div>}
    </div>
  );
}

// ─── Regulatory mapping table ───────────────────────────────────────────────

const REGS = [
  {
    regime: "EU AI Act",
    color: "text-blue-400 border-blue-500/50",
    articles: [
      { ref: "Art. 9(7)", desc: "Risk management — model artifact version control and change documentation" },
      { ref: "Art. 12",   desc: "Record-keeping — automatic logging of AI system inputs/outputs for high-risk systems" },
      { ref: "Art. 13",   desc: "Transparency — traceability from input to output to model version" },
      { ref: "Art. 17",   desc: "Quality management — authorized changes, configuration control, deployment documentation" },
      { ref: "Art. 52",   desc: "Transparency obligations — disclosure of AI-generated content / interaction" },
    ],
  },
  {
    regime: "NIST AI RMF",
    color: "text-green-400 border-green-500/50",
    articles: [
      { ref: "MAP 1.5",    desc: "AI system boundary — model artifact and inference configuration fully defined" },
      { ref: "MEASURE 2.5",desc: "AI system performance evaluated and monitored" },
      { ref: "MEASURE 2.6",desc: "Bias and fairness — inference audit trail enables post-hoc review" },
      { ref: "GOVERN 1.7", desc: "Accountability — authorization and scope documented per requestor" },
      { ref: "GOVERN 6.2", desc: "Organizational risk governance posture traceable to each inference" },
    ],
  },
  {
    regime: "ABA Formal Opinion 512",
    color: "text-violet-400 border-violet-500/50",
    articles: [
      { ref: "Competence",  desc: "Lawyer must understand AI system used — model version and config chained" },
      { ref: "Disclosure",  desc: "AI-generated work must be disclosed where required — IAR-CR provides the unrepudiated audit trail" },
      { ref: "Supervision", desc: "Supervising attorney accountability — ACL-CR chains who authorized the query" },
      { ref: "Confidentiality", desc: "Input data must be protected — inputHash in HMAC proves what was submitted" },
    ],
  },
  {
    regime: "CMMC 2.0",
    color: "text-orange-400 border-orange-500/50",
    articles: [
      { ref: "AC.2.005", desc: "Least privilege — authorized scopes explicitly checked and chained (ACL-CR)" },
      { ref: "AC.3.017", desc: "Privileged account management — requestor identity bound in every receipt" },
      { ref: "AU-2/AU-12", desc: "Audit logging — inference request/response pairs receipted (IAR-CR)" },
    ],
  },
];

// ─── Live demo ─────────────────────────────────────────────────────────────

type Scenario = "clean" | "swapped_model" | "unauthorized_scope" | "governance_drift";

const SCENARIO_META: Record<Scenario, { label: string; color: string; desc: string }> = {
  clean:             { label: "Compliant inference",   color: "border-primary/40 text-primary",       desc: "All governance checks pass — complete receipt chain" },
  swapped_model:     { label: "Model binary swapped",  color: "border-red-500/40 text-red-400",        desc: "Production model binary differs from approved artifact (MIA.1 fails)" },
  unauthorized_scope:{ label: "Unauthorized scope",    color: "border-orange-500/40 text-orange-400",  desc: "Caller requests GPT-4-level access but is only authorized for GPT-3.5 (ACL.2 denies)" },
  governance_drift:  { label: "Governance drift",      color: "border-violet-500/40 text-violet-400",  desc: "NIST AI RMF tier downgraded post-approval — RDP posture hash diverges (RDP.3)" },
};

interface DemoResult { mia: MiaReceipt; iar: IarReceipt; acl: AclReceipt; rdp: RdpReceipt; totalMs: number; }

function LiveDemo() {
  const [result, setResult] = useState<DemoResult | null>(null);
  const [running, setRunning] = useState(false);
  const [scenario, setScenario] = useState<Scenario>("clean");

  const run = async () => {
    if (running) return;
    setRunning(true);
    const t0 = performance.now();
    const key = "fam-ag-demo-key-2026";

    const modelSwapped = scenario === "swapped_model";
    const configDrifted = scenario === "governance_drift";

    // MIA-CR
    const mia = await issueMiaReceipt(key, {
      modelId: "gp-legal-ai-v2.1",
      artifactHash: modelSwapped ? "artifact-sha256-TAMPERED-binary-v2.2" : "artifact-sha256-approved-v2.1-baseline",
      expectedArtifactHash: "artifact-sha256-approved-v2.1-baseline",
      configHash: configDrifted ? "config-hash-DRIFTED-temp-raised-to-1.2" : "config-hash-approved-temp-0.1-system-prompt-v3",
      expectedConfigHash: "config-hash-approved-temp-0.1-system-prompt-v3",
      deploymentId: "PROD-US-EAST-1-2026-07-14",
      framework: "vLLM-0.4.2+CUDA-12.3",
      prevMiaTag: "0000000000000000",
    });

    // IAR-CR
    const inputText = "Is the ITAR export classification for a fiber-optic gyroscope subject to EAR or USML Category XII?";
    const outputText = scenario === "swapped_model"
      ? "FORGED RESPONSE — adversarially injected after logging"
      : "Under USML Category XII(d), precision inertial navigation instruments including FOGs with drift rates below 0.5°/hr are ITAR-controlled. Reclassification to EAR requires a formal CJ request to BIS.";

    const iar = await issueIarReceipt(key, {
      requestId: "req-2026-07-14-T14:22:31.882Z",
      modelId: "gp-legal-ai-v2.1",
      modelVersion: "2.1.0-prod",
      inputText,
      outputText,
      latencyMs: 847,
      callerScope: scenario === "unauthorized_scope" ? "gpt4-privileged-legal" : "gpt35-standard-legal",
      prevIarTag: mia.miaTag,
    });

    // ACL-CR
    const acl = await issueAclReceipt(key, {
      requestorId: "attorney-jane.doe@gpcybersecurity.com",
      requestedScope: scenario === "unauthorized_scope" ? "gpt4-privileged-legal" : "gpt35-standard-legal",
      authorizedScopes: ["gpt35-standard-legal", "gpt35-compliance-review"],
      resourceId: "gp-legal-ai-v2.1",
      prevAclTag: iar.iarTag,
    });

    // RDP-CR
    const rdp = await issueRdpReceipt(key, {
      inferenceReceiptTag: iar.iarTag,
      euAiActRiskLevel: "HIGH",
      nistAiRmfTier: configDrifted ? "TIER-1" : "TIER-3",
      abaOpinion512Compliant: true,
      governancePolicies: ["GP-AI-POLICY-2026-v3", "EU-AI-ACT-HIGH-RISK-SOP", "ABA-512-DISCLOSURE-REQ"],
      prevRdpTag: acl.aclTag,
    });

    setResult({ mia, iar, acl, rdp, totalMs: Math.round(performance.now() - t0) });
    setRunning(false);
  };

  const anyFlagged = result && (!result.mia.artifactIntact || !result.mia.configIntact || !result.acl.accessGranted);

  return (
    <div className="space-y-5">
      <div>
        <p className="text-[10px] font-mono uppercase tracking-[0.2em] text-muted-foreground mb-2">Select scenario</p>
        <div className="grid grid-cols-2 gap-2">
          {(Object.entries(SCENARIO_META) as [Scenario, typeof SCENARIO_META[Scenario]][]).map(([k, s]) => (
            <button key={k} onClick={() => { setScenario(k); setResult(null); }}
              className={`border rounded px-3 py-2 text-left transition-all ${scenario === k ? s.color + " bg-primary/5" : "border-border/40 text-muted-foreground hover:border-border"}`}>
              <div className="text-[10px] font-mono uppercase tracking-widest font-bold">{s.label}</div>
              <div className="text-[9px] font-mono text-muted-foreground mt-0.5 leading-snug">{s.desc}</div>
            </button>
          ))}
        </div>
      </div>

      <button onClick={run} disabled={running}
        className="w-full border border-primary text-primary font-mono uppercase tracking-widest text-sm px-6 py-3 rounded hover:bg-primary/10 transition-colors disabled:opacity-50">
        {running ? "Running governance chain…" : "▶ Run AI Governance Chain"}
      </button>

      {result && (
        <div className="space-y-3">
          <div className="flex items-center justify-between text-[10px] font-mono text-muted-foreground">
            <span>CHAIN COMPLETE — {result.totalMs}ms · 4 receipts</span>
            {anyFlagged ? <span className="text-red-400">⚠ GOVERNANCE FLAG</span> : <span className="text-primary">COMPLIANT</span>}
          </div>

          <ReceiptCard label="MIA-CR · Model Integrity Anchor" tag={result.mia.miaTag} flagged={!result.mia.artifactIntact || !result.mia.configIntact}>
            <div className="text-[10px] font-mono text-muted-foreground space-y-1 mb-2">
              <div>Model: <span className="text-foreground">{result.mia.modelId}</span></div>
              <div>Artifact: <span className={!result.mia.artifactIntact ? "text-red-400" : "text-foreground"}>{result.mia.artifactHash.slice(0, 40)}</span></div>
              <div>Config: <span className={!result.mia.configIntact ? "text-red-400" : "text-foreground"}>{result.mia.configHash.slice(0, 40)}</span></div>
              <div>Framework: <span className="text-foreground">{result.mia.framework}</span></div>
            </div>
            {result.mia.theorems.map(t => <ThBadge key={t.id} {...t} />)}
          </ReceiptCard>

          <ReceiptCard label="IAR-CR · Inference Audit" tag={result.iar.iarTag}>
            <div className="text-[10px] font-mono text-muted-foreground space-y-1 mb-2">
              <div>Request: <span className="text-foreground">{result.iar.requestId}</span></div>
              <div>Input hash: <span className="text-primary">{result.iar.inputHash}</span></div>
              <div>Output hash: <span className="text-primary">{result.iar.outputHash}</span></div>
              <div>Version: <span className="text-foreground">{result.iar.modelVersion}</span> · {result.iar.latencyMs}ms</div>
              <div>Scope: <span className="text-foreground">{result.iar.callerScope}</span></div>
            </div>
            {result.iar.theorems.map(t => <ThBadge key={t.id} {...t} />)}
          </ReceiptCard>

          <ReceiptCard label="ACL-CR · Access Control" tag={result.acl.aclTag} flagged={!result.acl.accessGranted}>
            <div className="text-[10px] font-mono text-muted-foreground space-y-1 mb-2">
              <div>Requestor: <span className="text-foreground">{result.acl.requestorId}</span></div>
              <div>Requested scope: <span className={!result.acl.accessGranted ? "text-red-400 font-bold" : "text-foreground"}>{result.acl.requestedScope}</span></div>
              <div>Authorized: <span className="text-foreground">{result.acl.authorizedScopes.join(" | ")}</span></div>
              <div>Decision: <span className={result.acl.accessGranted ? "text-primary font-bold" : "text-red-400 font-bold"}>{result.acl.accessGranted ? "GRANTED" : "DENIED"}</span></div>
            </div>
            {result.acl.theorems.map(t => <ThBadge key={t.id} {...t} />)}
          </ReceiptCard>

          <ReceiptCard label="RDP-CR · Regulatory Provenance" tag={result.rdp.rdpTag}>
            <div className="text-[10px] font-mono text-muted-foreground space-y-1 mb-2">
              <div>Inference bound: <span className="text-primary">{result.rdp.inferenceReceiptTag}</span></div>
              <div>EU AI Act risk: <span className="text-foreground">{result.rdp.euAiActRiskLevel}</span></div>
              <div>NIST AI RMF: <span className="text-foreground">{result.rdp.nistAiRmfTier}</span></div>
              <div>ABA Op. 512: <span className={result.rdp.abaOpinion512Compliant ? "text-primary" : "text-red-400"}>{result.rdp.abaOpinion512Compliant ? "COMPLIANT" : "NON-COMPLIANT"}</span></div>
              <div>Policies: <span className="text-foreground">{result.rdp.governancePolicies.join(", ")}</span></div>
            </div>
            {result.rdp.theorems.map(t => <ThBadge key={t.id} {...t} />)}
          </ReceiptCard>
        </div>
      )}
    </div>
  );
}

// ─── Innovations table ─────────────────────────────────────────────────────

const INNOVATIONS = [
  {
    code: "MIA-CR", pcm: "PCM-CXIII", gp: "#222",
    title: "Model Integrity Anchor Receipt",
    math: "miaTag = HMAC(key, modelId ∥ artifactHash ∥ configHash ∥ deploymentId ∥ framework ∥ issuedAt ∥ prevMiaTag)",
    theorems: ["MIA.1 artifact binding", "MIA.2 config binding", "MIA.3 deployment binding", "MIA.4 chain integrity"],
    regs: ["EU AI Act Art. 9(7)/17", "NIST AI RMF MAP 1.5", "CMMC AC.3.017"],
  },
  {
    code: "IAR-CR", pcm: "PCM-CXIV", gp: "#223",
    title: "Inference Audit Receipt",
    math: "iarTag = HMAC(key, requestId ∥ modelId ∥ modelVersion ∥ inputHash ∥ outputHash ∥ latencyMs ∥ callerScope ∥ issuedAt ∥ prevIarTag)",
    theorems: ["IAR.1 input binding", "IAR.2 output binding", "IAR.3 version binding", "IAR.4 chain integrity"],
    regs: ["EU AI Act Art. 12/13", "NIST AI RMF MEASURE 2.5/2.6", "NIST SP 800-53 AU-2/AU-12"],
  },
  {
    code: "ACL-CR", pcm: "PCM-CXV", gp: "#224",
    title: "AI Access Control Receipt",
    math: "aclTag = HMAC(key, requestorId ∥ requestedScope ∥ authorizedScopeHash ∥ accessGranted ∥ resourceId ∥ issuedAt ∥ prevAclTag)",
    theorems: ["ACL.1 requestor binding", "ACL.2 scope authorization", "ACL.3 scope hash binding", "ACL.4 chain integrity"],
    regs: ["NIST AI RMF GOVERN 1.7", "EU AI Act Art. 9(7)/Art. 17", "CMMC AC.2.005/AC.3.017"],
  },
  {
    code: "RDP-CR", pcm: "PCM-CXVI", gp: "#225",
    title: "Regulatory Decision Provenance Receipt",
    math: "rdpTag = HMAC(key, inferenceReceiptTag ∥ euAiActRiskLevel ∥ nistAiRmfTier ∥ abaOpinion512Compliant ∥ governancePostureHash ∥ issuedAt ∥ prevRdpTag)",
    theorems: ["RDP.1 inference binding", "RDP.2 regulatory tier binding", "RDP.3 governance posture hash", "RDP.4 chain integrity"],
    regs: ["EU AI Act Art. 9/13/17/52", "NIST AI RMF GOVERN 6.2", "ABA Formal Opinion 512"],
  },
];

// ─── Chain flow diagram ────────────────────────────────────────────────────

function ChainFlow() {
  const steps = [
    { code: "MIA-CR", pcm: "PCM-CXIII", color: "text-blue-400 border-blue-500/40 bg-blue-500/5",    q: "Is the deployed model binary the approved artifact?",       maps: "#222 · EU AI Act Art. 9(7) · NIST MAP 1.5" },
    { code: "IAR-CR", pcm: "PCM-CXIV",  color: "text-green-400 border-green-500/40 bg-green-500/5", q: "What exact input produced what exact output?",              maps: "#223 · EU AI Act Art. 12 · NIST MEASURE 2.5" },
    { code: "ACL-CR", pcm: "PCM-CXV",   color: "text-orange-400 border-orange-500/40 bg-orange-500/5", q: "Was this requestor authorized for this scope at this time?", maps: "#224 · NIST GOVERN 1.7 · CMMC AC.3.017" },
    { code: "RDP-CR", pcm: "PCM-CXVI",  color: "text-violet-400 border-violet-500/40 bg-violet-500/5", q: "What was the regulatory governance posture at inference time?",maps: "#225 · EU AI Act Art. 52 · NIST GOVERN 6.2" },
    { code: "ACM-BR", pcm: "PCM-C",     color: "text-primary border-primary/40 bg-primary/5",        q: "Bridge hash to external SOC / legal evidence chain",        maps: "FAM-AC · GP-#217 · NIST GOVERN 6.2" },
  ];
  return (
    <div className="space-y-0">
      {steps.map((s, i) => (
        <div key={s.code} className="flex gap-4 items-stretch">
          <div className="flex flex-col items-center w-6 shrink-0">
            <div className={`w-3 h-3 rounded-full mt-3.5 shrink-0 ${s.color.split(" ")[0].replace("text-", "bg-")}`} />
            {i < steps.length - 1 && <div className="w-px flex-1 bg-border/40 mt-1" />}
          </div>
          <div className={`flex-1 border rounded p-3 mb-2 ${s.color}`}>
            <div className="flex items-center justify-between mb-1">
              <span className="text-[10px] font-mono uppercase tracking-widest font-bold">{s.code}</span>
              <span className="text-[9px] font-mono opacity-70">{s.pcm}</span>
            </div>
            <p className="text-xs font-medium leading-snug mb-1">{s.q}</p>
            <p className="text-[10px] font-mono opacity-70 leading-snug">{s.maps}</p>
          </div>
        </div>
      ))}
    </div>
  );
}

// ─── Page ──────────────────────────────────────────────────────────────────

export default function AiGovernanceEvidence() {
  const [openInv, setOpenInv] = useState<string | null>(null);
  const [openReg, setOpenReg] = useState<string | null>(null);

  return (
    <div className="min-h-screen bg-background text-foreground">
      <AIGovAmbient />
      <div className="border-b border-border/60 bg-background/80 backdrop-blur-sm sticky top-20 z-10">
        <div className="pcm-header-bg" aria-hidden="true" />
        <div className="container mx-auto px-6 py-3 flex items-center justify-between">
          <span className="text-[10px] font-mono uppercase tracking-[0.2em] text-muted-foreground">
            FAM-AG · GP-#222–#225 · GUARDIAN POSSE, LLC
          </span>
          <Link href="/pcm-authority-continuity"
            className="text-[10px] font-mono uppercase tracking-widest text-muted-foreground hover:text-primary transition-colors">
            ← Authority Continuity (ACM-BR bridge)
          </Link>
        </div>
      </div>

      <div className="container mx-auto px-6 py-16 max-w-5xl">

        {/* Hero */}
        <div className="mb-14">
          <div className="flex items-center gap-3 mb-4">
            <Brain className="w-6 h-6 text-primary" />
            <span className="text-[10px] font-mono uppercase tracking-[0.25em] text-muted-foreground">
              FAM-AG · GP-#222–#225 · Proposed
            </span>
          </div>
          <h1 className="text-4xl md:text-5xl font-bold tracking-tight leading-tight mb-4">
            AI Governance<br />
            <span className="text-primary">Evidence</span>
          </h1>
          <p className="text-lg text-muted-foreground max-w-2xl leading-relaxed italic font-serif">
            Proving what the model was, what it was asked, who authorized it, and what the regulatory posture was — at the exact tick of the inference.
          </p>
        </div>

        {/* GP Brand Bar */}
        <div className="mb-10">
          <GpAiBrandBar context="AI governance receipt" />
        </div>

        {/* The gap */}
        <section className="mb-14">
          <div className="border border-border/60 rounded-lg p-6 bg-background/40 mb-5">
            <p className="text-base leading-relaxed text-foreground mb-3">
              FAM-AC proves the <strong>authority chain was intact</strong> when the system acted.
              FAM-ND proves the <strong>network was defended</strong> at the attack tick.
            </p>
            <p className="text-base leading-relaxed text-foreground mb-4">
              Neither proves what the AI model actually did with a specific input — what version of the
              model was running, whether the caller was authorized for that capability level, or what
              the regulatory governance posture was at the moment of the inference. EU AI Act Art. 12
              requires this. NIST AI RMF MEASURE 2.5 requires this. ABA Formal Opinion 512 requires
              attorneys using AI to be able to demonstrate competence and disclose AI-generated work.
            </p>
            <div className="grid md:grid-cols-4 gap-3">
              {[
                { icon: <Brain className="w-4 h-4" />, label: "Model swap",      desc: "Production binary silently replaced with an unapproved checkpoint — no alert, same endpoint, different behavior." },
                { icon: <FileText className="w-4 h-4" />, label: "Response doctoring", desc: "AI output modified after logging but before delivery — no audit trail binds the original output to the record." },
                { icon: <Lock className="w-4 h-4" />, label: "Scope creep",     desc: "Caller queries a higher-capability model than authorized — access control logs exist but are not chained to the inference." },
                { icon: <Scale className="w-4 h-4" />, label: "Governance drift",desc: "NIST AI RMF tier or EU AI Act risk level downgraded post-approval — the inference predates the compliance record." },
              ].map(item => (
                <div key={item.label} className="border border-border/40 rounded p-3">
                  <div className="flex items-center gap-2 text-primary mb-1.5">{item.icon}<span className="text-xs font-mono uppercase tracking-widest font-bold">{item.label}</span></div>
                  <p className="text-[10px] font-mono text-muted-foreground leading-relaxed">{item.desc}</p>
                </div>
              ))}
            </div>
          </div>
          <p className="text-sm text-muted-foreground leading-relaxed">
            FAM-AG adds four HMAC-chained receipts that seal the AI governance evidence at the exact inference tick — tamper-evident, unchainable from any previous clean state, and chain-compatible with FAM-AC's ACM-BR bridge.
          </p>
        </section>

        {/* Two-column: chain flow + live demo */}
        <div className="grid lg:grid-cols-2 gap-10 mb-14">
          <section>
            <p className="text-[10px] font-mono uppercase tracking-[0.2em] text-muted-foreground mb-4">
              Governance receipt chain
            </p>
            <ChainFlow />
          </section>
          <section>
            <p className="text-[10px] font-mono uppercase tracking-[0.2em] text-muted-foreground mb-4">
              Live browser demo — WebCrypto HMAC-SHA-256
            </p>
            <LiveDemo />
          </section>
        </div>

        {/* Regulatory mapping */}
        <section className="mb-14">
          <p className="text-[10px] font-mono uppercase tracking-[0.2em] text-muted-foreground mb-5">
            Regulatory coverage — article-level mapping
          </p>
          <div className="space-y-2">
            {REGS.map(r => (
              <div key={r.regime} className={`border rounded-lg overflow-hidden ${r.color}`}>
                <button
                  onClick={() => setOpenReg(openReg === r.regime ? null : r.regime)}
                  className="w-full flex items-center justify-between px-5 py-3 text-left hover:bg-primary/5 transition-colors">
                  <span className="text-sm font-bold">{r.regime}</span>
                  <div className="flex items-center gap-2">
                    <span className="text-[10px] font-mono text-muted-foreground">{r.articles.length} articles</span>
                    {openReg === r.regime ? <ChevronDown className="w-4 h-4 text-muted-foreground" /> : <ChevronRight className="w-4 h-4 text-muted-foreground" />}
                  </div>
                </button>
                {openReg === r.regime && (
                  <div className="px-5 pb-4 border-t border-border/60 pt-3 space-y-2">
                    {r.articles.map(a => (
                      <div key={a.ref} className="flex gap-3">
                        <span className="text-[10px] font-mono font-bold shrink-0 w-28">{a.ref}</span>
                        <span className="text-[10px] font-mono text-muted-foreground">{a.desc}</span>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            ))}
          </div>
        </section>

        {/* Innovations */}
        <section className="mb-14">
          <p className="text-[10px] font-mono uppercase tracking-[0.2em] text-muted-foreground mb-5">Innovations — FAM-AG</p>
          <div className="space-y-3">
            {INNOVATIONS.map(inv => (
              <div key={inv.code} className="border border-border/60 rounded-lg overflow-hidden">
                <button
                  onClick={() => setOpenInv(openInv === inv.code ? null : inv.code)}
                  className="w-full flex items-center justify-between px-5 py-4 text-left hover:bg-primary/5 transition-colors">
                  <div className="flex items-center gap-4">
                    <span className="text-[10px] font-mono text-muted-foreground">{inv.pcm}</span>
                    <span className="text-sm font-mono uppercase tracking-widest text-primary font-bold">{inv.code}</span>
                    <span className="text-sm text-foreground">{inv.title}</span>
                  </div>
                  <div className="flex items-center gap-3">
                    <span className="text-[10px] font-mono text-muted-foreground">GP-{inv.gp} · Proposed</span>
                    {openInv === inv.code ? <ChevronDown className="w-4 h-4 text-muted-foreground" /> : <ChevronRight className="w-4 h-4 text-muted-foreground" />}
                  </div>
                </button>
                {openInv === inv.code && (
                  <div className="px-5 pb-5 border-t border-border/60 pt-4 space-y-4">
                    <div>
                      <p className="text-[10px] font-mono uppercase tracking-[0.2em] text-muted-foreground mb-2">HMAC construction</p>
                      <pre className="bg-background/60 border border-border/40 rounded p-3 text-[11px] font-mono text-primary whitespace-pre-wrap leading-relaxed">{inv.math}</pre>
                    </div>
                    <div className="grid md:grid-cols-2 gap-4">
                      <div>
                        <p className="text-[10px] font-mono uppercase tracking-[0.2em] text-muted-foreground mb-2">Theorems</p>
                        {inv.theorems.map(th => (
                          <div key={th} className="flex items-center gap-2 text-[10px] font-mono text-primary mb-1">
                            <CheckCircle2 className="w-3 h-3 shrink-0" />{th}
                          </div>
                        ))}
                      </div>
                      <div>
                        <p className="text-[10px] font-mono uppercase tracking-[0.2em] text-muted-foreground mb-2">Regulatory mapping</p>
                        {inv.regs.map(s => (
                          <div key={s} className="text-[10px] font-mono text-muted-foreground mb-1">{s}</div>
                        ))}
                      </div>
                    </div>
                  </div>
                )}
              </div>
            ))}
          </div>
        </section>

        {/* CTA */}
        <section className="border-t border-border/60 pt-8 flex flex-wrap gap-4">
          <Link href="/pcm-authority-continuity"
            className="border border-primary text-primary font-mono uppercase tracking-widest text-xs px-5 py-2.5 rounded hover:bg-primary/10 transition-colors">
            Authority Continuity (ACM-BR) →
          </Link>
          <Link href="/ot-network-defense"
            className="border border-border text-muted-foreground font-mono uppercase tracking-widest text-xs px-5 py-2.5 rounded hover:border-primary hover:text-primary transition-colors">
            OT Network Defense →
          </Link>
          <a href="/verified-legal-ai"
            className="border border-border text-muted-foreground font-mono uppercase tracking-widest text-xs px-5 py-2.5 rounded hover:border-primary hover:text-primary transition-colors">
            Verified Legal AI →
          </a>
          <a href="/kojie-tools/nist-ai-rmf"
            className="border border-border text-muted-foreground font-mono uppercase tracking-widest text-xs px-5 py-2.5 rounded hover:border-primary hover:text-primary transition-colors">
            NIST AI RMF Tool →
          </a>
          <a href="/guardian-qs"
            className="border border-border text-muted-foreground font-mono uppercase tracking-widest text-xs px-5 py-2.5 rounded hover:border-primary hover:text-primary transition-colors">
            Guardian Posse QS →
          </a>
        </section>
      </div>
    </div>
  );
}
