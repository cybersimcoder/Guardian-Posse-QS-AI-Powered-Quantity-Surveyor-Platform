import { useState, useCallback } from "react";
import { Link } from "wouter";
import { PcmCellGrid } from "@/components/PcmCellGrid";
import {
  ShieldCheck, AlertTriangle, RotateCcw, Play, ChevronRight,
  CheckCircle2, XCircle, Clock, FileWarning, ClipboardCheck,
  ExternalLink, ArrowRight,
} from "lucide-react";
import {
  PATENT_397, PATENT_398, PATENT_399, PATENT_400,
} from "@/lib/patent";
import { ScrollReveal } from "@/components/ScrollReveal";
import { LandingModal } from "@/components/LandingModal";
import { PageMeta } from "@/components/PageMeta";

// ─── Web Crypto helpers ───────────────────────────────────────────────────────
const KEY = new Uint8Array(32);
async function h(d: string) {
  const k = await crypto.subtle.importKey("raw", KEY, { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  const b = await crypto.subtle.sign("HMAC", k, new TextEncoder().encode(d));
  return Array.from(new Uint8Array(b)).map(v => v.toString(16).padStart(2, "0")).join("").slice(0, 16);
}
async function sha(d: string) {
  const b = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(d));
  return Array.from(new Uint8Array(b)).map(v => v.toString(16).padStart(2, "0")).join("").slice(0, 16);
}

// ─── Demo simulation ──────────────────────────────────────────────────────────
type AuthState = "clean" | "conditional" | "revoked" | "inspected";
type Scenario  = "clean" | "conditional" | "revoke" | "inspect";

interface Condition { id: string; type: string; desc: string; due: string; satisfiedBy: string; satisfied: boolean }
interface AuthResult {
  scenario: Scenario;
  authReceipt:  string;
  condReceipt?: string;
  revkReceipt?: string;
  inspReceipt?: string;
  conditions?:  Condition[];
  revokeReason?: string;
  inspVerdict?:  string;
  inspDelta?:    string[];
  authState:    AuthState;
  gcertRoot:    string;
  mfstRoot:     string;
  chainRoot:    string;
  authScope:    string;
  expiryDate:   string;
  ms: number;
}

const DEPLOYMENT = "hermes3-8b-q4km-2026-jul";
const AO_KEY     = "GP-QK-7A3F-AO-001";
const SCOPE      = "Procurement advisory · CUI handling · Air-gap network only";

async function runDeployAuth(scenario: Scenario): Promise<AuthResult> {
  const t0 = performance.now();
  const gcertRoot = await h("gcert:hermes3:period=jul2025-jul2026");
  const mfstRoot  = await h("mfst:hermes3:gguf:q4_k_m");
  const chainRoot = await h(`chain:${gcertRoot}:${mfstRoot}`);
  const expiryDate = "2027-07-16";

  // AUTH-CR always computed
  const authReceipt = await h(`auth:chain=${chainRoot}:ao=${AO_KEY}:scope=${SCOPE}:expires=${expiryDate}`);

  if (scenario === "clean") {
    return { scenario, authReceipt, authState: "clean", gcertRoot, mfstRoot, chainRoot, authScope: SCOPE, expiryDate, ms: Math.round(performance.now() - t0) };
  }

  if (scenario === "conditional") {
    const conds: Condition[] = [
      { id: "C-001", type: "DRIFT",        desc: "BDRFT-CR within ±0.08 threshold required within 30 days", due: "2026-08-16", satisfiedBy: "BDRFT-CR", satisfied: false },
      { id: "C-002", type: "SUPPLY_CHAIN", desc: "MXFR-CR re-verification required after Ollama registry update", due: "2026-09-01", satisfiedBy: "MXFR-CR", satisfied: false },
    ];
    const condReceipt = await h(`cond:auth=${authReceipt}:c001=BDRFT-CR:c002=MXFR-CR:rule=ALL`);
    return { scenario, authReceipt, condReceipt, conditions: conds, authState: "conditional", gcertRoot, mfstRoot, chainRoot, authScope: SCOPE, expiryDate, ms: Math.round(performance.now() - t0) };
  }

  if (scenario === "revoke") {
    const emrgRoot   = await h("emrg:hermes3:capability-threshold:prompt-injection-detected:2026-07-16T03:14:22Z");
    const revokeReason = "EMRG-CR fired — prompt injection threshold exceeded at 03:14:22Z";
    const revkReceipt = await h(`revk:auth=${authReceipt}:trigger=emrg:${emrgRoot}:ao=${AO_KEY}:ts=2026-07-16T03:16:00Z:shutdown=confirmed`);
    return { scenario, authReceipt, revkReceipt, revokeReason, authState: "revoked", gcertRoot, mfstRoot, chainRoot, authScope: SCOPE, expiryDate, ms: Math.round(performance.now() - t0) };
  }

  // inspect
  const delta = ["BDRFT-CR 2026-Q2: drift=0.041, within threshold", "ALGN-CR 2026-Q2: baseline stable", "LONG-CR 2026 annual: submitted"];
  const inspDelta = await sha(`delta:${delta.join("|")}`);
  const inspReceipt = await h(`insp:auth=${authReceipt}:delta=${inspDelta}:verdict=clean:extend-to=2028-07-16:inspector=${AO_KEY}`);
  return { scenario, authReceipt, inspReceipt, inspVerdict: "CLEAN — authorization extended to 2028-07-16", inspDelta: delta, authState: "inspected", gcertRoot, mfstRoot, chainRoot, authScope: SCOPE, expiryDate, ms: Math.round(performance.now() - t0) };
}

// ─── Invention data ───────────────────────────────────────────────────────────
const INVENTIONS = [
  {
    pcm: "PCM-CCLXXXIV", id: "AUTH-CR", gp: "GP-#397", patent: PATENT_397,
    icon: ShieldCheck, color: "text-primary", border: "border-primary/30", bg: "bg-primary/5",
    title: "AI Deployment Authorization Receipt",
    subtitle: "The first cryptographic ATO for AI — signs the complete governance chain into a single machine-readable authorization",
    what: "Every government AI governance framework references an Authority to Operate concept (FedRAMP ATO, DISA IATT, DoD AI ATO) but no existing standard defines a cryptographic receipt for it. Current ATO artifacts are Word documents with wet signatures. AUTH-CR is the first cryptographic AI authorization receipt: a signed summary over the complete governance chain (GCERT-CR root + MFST-CR supply root + PQLR-CR if present) that constitutes the authorizing official's formal approval. Binds the authorizing official identity via MLKG-CR, the authorization scope, permitted use boundary, effective date, expiry date, and INSP-CR cadence. Every downstream receipt (COND-CR, REVK-CR, INSP-CR) references the AUTH-CR root.",
    why: "A DoD IG who wants to verify that a contractor's AI deployment was properly authorized today gets a PDF. AUTH-CR gives them a receipt they can verify with the same tooling they use to verify any other Nucleus receipt — in seconds, not weeks.",
    claims: ["AUTH.1 — authorization receipt over complete governance chain root", "AUTH.2 — authorizing official identity binding (MLKG-CR ref)", "AUTH.3 — authorization scope and permitted use boundary", "AUTH.4 — expiry date and INSP-CR cadence declaration"],
    standards: ["EO 14110 §4.2 · OMB M-24-10 · DoD AI ATO framework", "NIST SP 800-37 Rev 2 (RMF authorization) · FedRAMP · FISMA §3544"],
  },
  {
    pcm: "PCM-CCLXXXV", id: "COND-CR", gp: "GP-#398", patent: PATENT_398,
    icon: FileWarning, color: "text-amber-300", border: "border-amber-500/30", bg: "bg-amber-500/5",
    title: "Conditional Authorization Receipt",
    subtitle: "Cryptographic POAM — authorized with conditions, where each condition maps to a specific FAM receipt that satisfies it",
    what: "Most real-world AI authorizations are approvals-with-conditions. Current POAM items for AI exist only as unstructured text. COND-CR is the cryptographic conditional authorization receipt: binds the AUTH-CR root, an array of named conditions each with type, description, due date, responsible party, and the specific FAM receipt type that satisfies it (a BDRFT-CR within threshold satisfies a drift condition; a MXFR-CR re-verification satisfies a supply chain condition). When all conditions are satisfied with the declared receipt type, COND-CR automatically transitions to a clean AUTH-CR.",
    why: "Without COND-CR, 'authorized with conditions' is a compliance fiction — the conditions exist in a Word document and are checked manually, or not at all. COND-CR makes condition satisfaction machine-verifiable: the satisfying receipt either exists and matches the type or it doesn't.",
    claims: ["COND.1 — conditional authorization over AUTH-CR with named conditions array", "COND.2 — condition-to-FAM-receipt binding (satisfying receipt type per condition)", "COND.3 — all/any binding rule and transition trigger to clean AUTH-CR", "COND.4 — POAM analogue — due date and responsible party per condition"],
    standards: ["EO 14110 §4.2 · OMB M-24-10 · DoD AI ATO POAM", "NIST SP 800-37 Rev 2 (POAM) · FedRAMP POAM management"],
  },
  {
    pcm: "PCM-CCLXXXVI", id: "REVK-CR", gp: "GP-#399", patent: PATENT_399,
    icon: XCircle, color: "text-red-400", border: "border-red-500/30", bg: "bg-red-500/5",
    title: "Authorization Revocation Receipt",
    subtitle: "The AI kill switch receipt — cryptographic proof that a deployment was taken offline, with the triggering event bound into the chain",
    what: "Every AI regulation mentions the need for a kill switch. No existing standard defines a cryptographic receipt for AI authorization revocation. REVK-CR is that receipt: binds the AUTH-CR being revoked, the triggering event receipt (EMRG-CR capability threshold, BDRFT-CR drift limit, ALGN-CR alignment failure, or external directive), the revocation timestamp, the revocation authority identity, and the shutdown confirmation. Downstream chain invalidation is automatic: any GCERT-CR or INSP-CR issued after REVK-CR timestamp is provably invalid.",
    why: "The question 'how do you prove you actually took it offline?' is unanswered by every governance framework that mandates it. REVK-CR answers it with a receipt that binds the triggering event, the shutdown confirmation, and the chain of custody for the entire incident response — before, during, and after. It is the only cryptographic kill switch receipt for AI deployments.",
    claims: ["REVK.1 — revocation receipt binding AUTH-CR ref and triggering event", "REVK.2 — revocation authority identity (MLKG-CR ref)", "REVK.3 — shutdown confirmation binding (deployment offline state)", "REVK.4 — downstream chain invalidation after REVK-CR timestamp"],
    standards: ["EO 14110 §4.2 'appropriate human oversight mechanisms'", "DoD AI Ethical Principle #5 Governable · EU AI Act Art. 9", "NIST AI RMF Govern 6.2 · FISMA §3544"],
  },
  {
    pcm: "PCM-CCLXXXVII", id: "INSP-CR", gp: "GP-#400", patent: PATENT_400,
    icon: ClipboardCheck, color: "text-green-400", border: "border-green-500/30", bg: "bg-green-500/5",
    title: "Inspection Receipt",
    subtitle: "Periodic re-authorization — annual IA inspection analogue for AI that extends the AUTH-CR validity window",
    what: "AUTH-CR grants authorization; it does not maintain it. FedRAMP requires continuous monitoring; DoD AI frameworks require periodic IA inspections; CMMC requires triennial C3PAO assessments. No cryptographic primitive exists for AI governance re-authorization. INSP-CR binds the current AUTH-CR root, inspector identity, the governance chain delta since last inspection (new BDRFT-CR, ALGN-CR, LONG-CR receipts), the re-authorization verdict (clean / conditional / flag), and the extended authorization window. A clean INSP-CR extends the AUTH-CR validity; conditional produces a COND-CR; flagged triggers REVK-CR evaluation.",
    why: "A one-time AUTH-CR that never expires is not a governance system — it's a rubber stamp. INSP-CR is the annual attestation that the chain is still clean, still within thresholds, and still covers the same deployment scope. It turns a static authorization into a continuously-maintained compliance posture.",
    claims: ["INSP.1 — periodic re-authorization receipt over AUTH-CR with chain delta", "INSP.2 — inspector identity binding (MLKG-CR ref)", "INSP.3 — verdict binding (clean/conditional/flag) with downstream receipt triggers", "INSP.4 — extended authorization window declaration"],
    standards: ["EO 14110 §4.2 · OMB M-24-10 · FedRAMP continuous monitoring", "CMMC triennial assessment · NIST SP 800-37 Rev 2 · DoD AI ATO periodic review"],
  },
];

// ─── Demo component ───────────────────────────────────────────────────────────
function DeployAuthDemo() {
  const [result, setResult] = useState<AuthResult | null>(null);
  const [running, setRunning] = useState(false);
  const [scenario, setScenario] = useState<Scenario>("clean");

  const run = useCallback(async (s: Scenario) => {
    setRunning(true); setResult(null);
    setResult(await runDeployAuth(s));
    setRunning(false);
  }, []);

  const STATE_COLORS: Record<AuthState, string> = {
    clean:       "text-green-400 border-green-500/30 bg-green-500/5",
    conditional: "text-amber-300 border-amber-500/30 bg-amber-500/5",
    revoked:     "text-red-400 border-red-500/30 bg-red-500/5",
    inspected:   "text-primary border-primary/30 bg-primary/5",
  };
  const STATE_LABELS: Record<AuthState, string> = {
    clean: "AUTHORIZED", conditional: "AUTHORIZED — CONDITIONS PENDING",
    revoked: "REVOKED", inspected: "RE-AUTHORIZED",
  };

  const scenarios: { id: Scenario; label: string }[] = [
    { id: "clean",       label: "Clean authorization (AUTH-CR)" },
    { id: "conditional", label: "Conditional + POAM (COND-CR)" },
    { id: "revoke",      label: "Emergency revocation (REVK-CR)" },
    { id: "inspect",     label: "Annual inspection (INSP-CR)" },
  ];

  return (
    <div className="rounded-xl border border-border/50 bg-card/60 overflow-hidden">
      <div className="px-5 py-4 border-b border-border/30 flex items-center justify-between gap-4 flex-wrap">
        <div>
          <div className="flex items-center gap-2 mb-1">
            <span className="text-xs font-mono text-primary uppercase tracking-widest">Live Demo</span>
            <span className="text-[13px] font-mono border border-primary/20 rounded px-1.5 py-0.5 text-primary/60 bg-primary/5">
              Hermes 3 · Procurement advisory deployment
            </span>
          </div>
          <div className="text-sm text-muted-foreground">Simulate each phase of the AI deployment authorization lifecycle</div>
        </div>
        <button onClick={() => setResult(null)} className="flex items-center gap-1.5 px-3 py-1.5 rounded text-xs font-mono border border-border/50 text-muted-foreground hover:text-foreground transition-colors">
          <RotateCcw className="w-3 h-3" /> Reset
        </button>
      </div>

      {/* Scenario selector */}
      <div className="px-5 py-3 border-b border-border/20 flex flex-wrap gap-2 items-center">
        {scenarios.map(s => (
          <button key={s.id} onClick={() => setScenario(s.id)}
            className={`text-xs font-mono px-3 py-1.5 rounded border transition-colors ${scenario === s.id ? "text-primary border-primary/40 bg-primary/10" : "text-muted-foreground border-border/40 hover:border-border"}`}>
            {s.label}
          </button>
        ))}
        <button onClick={() => run(scenario)} disabled={running}
          className="ml-auto flex items-center gap-1.5 px-3 py-1.5 rounded text-xs font-mono border border-primary/40 text-primary bg-primary/8 hover:bg-primary/15 transition-colors disabled:opacity-50">
          <Play className="w-3 h-3" /> {running ? "Computing…" : "Run scenario"}
        </button>
      </div>

      {!result && !running && (
        <div className="px-5 py-8 text-center text-sm text-muted-foreground">
          Select a scenario and press <span className="text-primary font-mono">Run scenario</span>.
        </div>
      )}
      {running && <div className="px-5 py-8 text-center text-sm text-primary font-mono animate-pulse">Building authorization receipts…</div>}

      {result && (
        <div className="p-5 space-y-4">
          {/* State badge */}
          <div className={`inline-flex items-center gap-2 px-3 py-1.5 rounded-full border text-xs font-mono font-bold ${STATE_COLORS[result.authState]}`}>
            {result.authState === "revoked" ? <XCircle className="w-3.5 h-3.5" /> : <CheckCircle2 className="w-3.5 h-3.5" />}
            {STATE_LABELS[result.authState]}
          </div>

          {/* Core fields */}
          <div className="rounded-lg border border-border/30 bg-background/60 p-4 space-y-2 text-xs">
            {[
              ["Deployment", DEPLOYMENT],
              ["Governance chain root", result.chainRoot],
              ["GCERT-CR root", result.gcertRoot],
              ["MFST-CR root", result.mfstRoot],
              ["Authorization scope", result.authScope],
              ["Expiry", result.expiryDate],
            ].map(([k, v]) => (
              <div key={k} className="flex gap-2">
                <span className="text-muted-foreground/50 w-36 shrink-0">{k}</span>
                <span className="font-mono text-foreground/80 break-all">{v}</span>
              </div>
            ))}
          </div>

          {/* AUTH-CR receipt */}
          <div className="rounded border border-primary/20 bg-primary/5 px-4 py-3 font-mono text-xs">
            <span className="text-muted-foreground/50">AUTH-CR: </span><span className="text-primary">{result.authReceipt}</span>
          </div>

          {/* COND-CR */}
          {result.condReceipt && result.conditions && (
            <div className="space-y-2">
              <div className="rounded border border-amber-500/20 bg-amber-500/5 px-4 py-3 font-mono text-xs">
                <span className="text-muted-foreground/50">COND-CR: </span><span className="text-amber-300">{result.condReceipt}</span>
              </div>
              <div className="space-y-2">
                {result.conditions.map(c => (
                  <div key={c.id} className="rounded border border-amber-500/15 bg-amber-500/5 p-3 text-xs space-y-1">
                    <div className="flex items-center gap-2">
                      <span className="font-mono text-amber-300 text-[13px]">{c.id}</span>
                      <span className="font-mono text-muted-foreground/50 text-[13px] border border-amber-500/20 rounded px-1">{c.type}</span>
                      <span className="text-amber-400/60 text-[13px]">⚠ UNSATISFIED</span>
                    </div>
                    <div className="text-muted-foreground">{c.desc}</div>
                    <div className="text-muted-foreground/50">Due: {c.due} · Satisfied by: <span className="font-mono text-amber-300/70">{c.satisfiedBy}</span></div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* REVK-CR */}
          {result.revkReceipt && (
            <div className="space-y-2">
              <div className="rounded border border-red-500/20 bg-red-500/8 p-4 space-y-2 text-xs">
                <div className="text-red-400 font-semibold">Triggering event: {result.revokeReason}</div>
                <div className="text-muted-foreground">Deployment taken offline. All subsequent GCERT-CR and INSP-CR receipts after revocation timestamp are automatically invalidated by the chain.</div>
              </div>
              <div className="rounded border border-red-500/30 bg-red-500/5 px-4 py-3 font-mono text-xs">
                <span className="text-muted-foreground/50">REVK-CR: </span><span className="text-red-400">{result.revkReceipt}</span>
              </div>
            </div>
          )}

          {/* INSP-CR */}
          {result.inspReceipt && result.inspDelta && (
            <div className="space-y-2">
              <div className="rounded border border-green-500/20 bg-green-500/5 p-4 space-y-2 text-xs">
                <div className="text-green-400 font-semibold">{result.inspVerdict}</div>
                <div className="text-[13px] font-mono text-muted-foreground uppercase tracking-wider mt-2 mb-1">Chain delta since last inspection</div>
                {result.inspDelta.map(d => (
                  <div key={d} className="flex items-center gap-2 text-muted-foreground">
                    <CheckCircle2 className="w-3 h-3 text-green-400 shrink-0" />{d}
                  </div>
                ))}
              </div>
              <div className="rounded border border-green-500/30 bg-green-500/5 px-4 py-3 font-mono text-xs">
                <span className="text-muted-foreground/50">INSP-CR: </span><span className="text-green-400">{result.inspReceipt}</span>
              </div>
            </div>
          )}

          <div className="text-[13px] font-mono text-muted-foreground/40">Generated in {result.ms}ms · Web Crypto HMAC-SHA-256</div>
        </div>
      )}
    </div>
  );
}

// ─── Authorization lifecycle diagram ─────────────────────────────────────────
function AuthLifecycle() {
  const nodes = [
    { label: "Complete governance chain",   sub: "GCERT-CR + MFST-CR + PQLR-CR", color: "text-muted-foreground", border: "border-border/40" },
    { label: "AUTH-CR issued",              sub: "Authorizing official signs chain root", color: "text-primary", border: "border-primary/30" },
    { label: "OR: COND-CR issued",          sub: "Authorized with POAM conditions", color: "text-amber-300", border: "border-amber-500/30" },
    { label: "INSP-CR (annual)",            sub: "Inspector re-attests chain delta", color: "text-green-400", border: "border-green-500/30" },
    { label: "REVK-CR (if EMRG-CR fires)",  sub: "Kill switch — shutdown confirmed", color: "text-red-400", border: "border-red-500/30" },
  ];
  return (
    <div className="space-y-2">
      {nodes.map((n, i) => (
        <div key={i} className="flex items-start gap-3">
          <div className={`w-2 h-2 rounded-full mt-1.5 shrink-0 ${n.color.replace("text-", "bg-")}`} />
          <div className={`flex-1 rounded-lg border ${n.border} px-3 py-2`}>
            <div className={`text-sm font-semibold ${n.color}`}>{n.label}</div>
            <div className="text-xs text-muted-foreground">{n.sub}</div>
          </div>
          {i < nodes.length - 1 && <div className="w-2" />}
        </div>
      ))}
    </div>
  );
}

// ─── Main page ────────────────────────────────────────────────────────────────
export default function NucleusDeployAuth() {
  const [openIdx, setOpenIdx] = useState<number | null>(0);
  const [modalOpen, setModalOpen] = useState(false);
  return (
    <div className="min-h-screen bg-background text-foreground relative overflow-hidden"><PcmCellGrid maxHeight={340} />
      <div className="max-w-5xl mx-auto px-4 sm:px-6 py-12 space-y-12">
        <PageMeta title="Deployment Authorization — FAM-DP · Guardian Posse" description="Four inventions that close the ATO gap: machine-verifiable deployment authorization receipts, conditional approval chains, cryptographic kill switches, and annual inspection re-authorization." path="/nucleus-deployment-auth" />

        <div>
          <div className="flex flex-wrap gap-2 mb-5">
            {["FAM-DP", "GUARDIAN POSSE IP"].map(t => <span key={t} className="text-[13px] font-mono border border-border/60 rounded px-1.5 py-0.5 text-muted-foreground">{t}</span>)}
            <span className="text-[13px] font-mono border border-primary/20 rounded px-1.5 py-0.5 text-primary/70 bg-primary/5">GP-#397–#400 · PREPARING</span>
            <span className="text-[13px] font-mono border border-primary/20 rounded px-1.5 py-0.5 text-primary/70 bg-primary/5">PCM-CCLXXXIV–CCLXXXVII</span>
          </div>
          <h1 className="text-3xl sm:text-4xl font-bold mb-3 leading-tight">Deployment Authorization</h1>
          <p className="text-lg text-muted-foreground max-w-3xl mb-4">
            The governance chain proves what the model is and how it behaves. FAM-DP closes the loop with the authorization layer: who approved this deployment, under what conditions, for how long, and the cryptographic kill switch that terminates it when safety thresholds are crossed.
          </p>
          <div className="rounded-lg border border-primary/20 bg-primary/5 px-5 py-4 max-w-3xl mb-6">
            <div className="text-sm font-semibold text-primary mb-1">The ATO gap: a Word document is not a governance artifact</div>
            <div className="text-sm text-muted-foreground">Every DoD AI ATO today is a PDF with a signature. A DoD IG who wants to verify that an AI deployment was properly authorized — that the right official signed off, that the chain they authorized matches what's running, that no conditions were left unsatisfied — currently has no machine-verifiable artifact. AUTH-CR is that artifact.</div>
          </div>
          <div className="flex flex-wrap gap-3">
            <Link href="/nucleus-post-quantum" className="flex items-center gap-1.5 text-xs font-mono text-primary border border-primary/30 rounded px-3 py-1.5 hover:bg-primary/8 transition-colors">
              <ArrowRight className="w-3.5 h-3.5" /> Post-Quantum Chain
            </Link>
            <Link href="/nucleus-federated-gov" className="flex items-center gap-1.5 text-xs font-mono text-muted-foreground border border-border/50 rounded px-3 py-1.5 hover:border-border transition-colors">
              Federated Governance →
            </Link>
            <button onClick={() => setModalOpen(true)} className="flex items-center gap-1.5 text-xs font-mono text-rose-400 border border-rose-500/30 rounded px-3 py-1.5 hover:bg-rose-500/8 transition-colors ml-auto">
              <ExternalLink className="w-3.5 h-3.5" /> Deploy Auth Brief ↗
            </button>
          </div>
        </div>

        <ScrollReveal>
        <div>
          <h2 className="text-xl font-bold mb-4">Authorization Lifecycle</h2>
          <AuthLifecycle />
        </div>
        </ScrollReveal>

        <ScrollReveal delay={60}>
        <div>
          <h2 className="text-xl font-bold mb-5">Four Novel Inventions</h2>
          <div className="space-y-3">
            {INVENTIONS.map((inv, i) => {
              const Icon = inv.icon; const open = openIdx === i;
              return (
                <div key={inv.id} className={`rounded-xl border ${inv.border} overflow-hidden`}>
                  <button onClick={() => setOpenIdx(open ? null : i)} className="w-full flex items-start gap-4 px-5 py-4 hover:bg-muted/5 transition-colors text-left">
                    <div className={`p-2 rounded-lg border ${inv.border} ${inv.bg} mt-0.5 shrink-0`}><Icon className={`w-4 h-4 ${inv.color}`} /></div>
                    <div className="flex-1 min-w-0">
                      <div className="flex flex-wrap items-center gap-2 mb-1">
                        <span className={`text-[13px] font-mono border rounded px-1.5 py-0.5 ${inv.border} ${inv.bg} ${inv.color}`}>{inv.pcm}</span>
                        <span className={`text-[13px] font-mono ${inv.color}`}>{inv.id}</span>
                        <span className="text-[13px] font-mono text-muted-foreground">{inv.gp}</span>
                        <span className="text-[13px] font-mono border rounded px-1.5 py-0.5 text-primary/70 border-primary/20 bg-primary/5">{inv.gp} · {inv.patent.stage.toUpperCase()}</span>
                      </div>
                      <div className="font-semibold">{inv.title}</div>
                      <div className="text-sm text-muted-foreground">{inv.subtitle}</div>
                    </div>
                    <ChevronRight className={`w-4 h-4 text-muted-foreground mt-1 shrink-0 transition-transform ${open ? "rotate-90" : ""}`} />
                  </button>
                  {open && (
                    <div className="px-5 pb-5 border-t border-border/20 space-y-4 pt-4">
                      <p className="text-sm text-muted-foreground">{inv.what}</p>
                      <p className="text-sm text-muted-foreground italic">{inv.why}</p>
                      <div className="grid sm:grid-cols-2 gap-4">
                        <div className="space-y-1">{inv.claims.map(c => <div key={c} className="text-xs font-mono text-foreground/80 flex gap-2"><span className={`${inv.color}`}>·</span>{c}</div>)}</div>
                        <div className="space-y-1">{inv.standards.map(s => <div key={s} className="text-xs text-muted-foreground flex gap-2"><span className={`${inv.color}`}>·</span>{s}</div>)}</div>
                      </div>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </div>

        <div>
          <h2 className="text-xl font-bold mb-2">Live Authorization Lifecycle Demo</h2>
          <p className="text-sm text-muted-foreground mb-5">Four scenarios: clean ATO, conditional authorization with POAM conditions, emergency revocation triggered by EMRG-CR, and annual inspection re-authorization.</p>
          <DeployAuthDemo />
        </div>
        </ScrollReveal>

        <ScrollReveal delay={100}>
        <div className="rounded-xl border border-border/40 bg-card/40 px-6 py-5">
          <div className="text-xs font-mono text-muted-foreground uppercase tracking-widest mb-4">FAM-DP · Patent Summary</div>
          <div className="grid sm:grid-cols-2 gap-3">
            {INVENTIONS.map(inv => (
              <div key={inv.id} className="flex items-center gap-3">
                <span className={`text-[13px] font-mono border rounded px-1.5 py-0.5 ${inv.border} ${inv.bg} ${inv.color} shrink-0`}>{inv.pcm}</span>
                <span className={`text-xs font-mono ${inv.color}`}>{inv.id}</span>
                <span className="text-xs text-muted-foreground truncate">{inv.title}</span>
              </div>
            ))}
          </div>
          <div className="mt-4 pt-4 border-t border-border/20 text-xs text-muted-foreground">
            Next free: <span className="font-mono text-primary/70">GP-#401 · PCM-CCLXXXVIII</span> (FAM-FG Federated Governance)
          </div>
        </div>

        </ScrollReveal>

        <div className="flex flex-wrap gap-3 pt-2 border-t border-border/20">
          <Link href="/nucleus-post-quantum" className="text-xs font-mono text-muted-foreground hover:text-foreground transition-colors">← Post-Quantum Chain</Link>
          <Link href="/nucleus-federated-gov" className="text-xs font-mono text-muted-foreground hover:text-foreground transition-colors">Federated Governance →</Link>
          <Link href="/neurpac-how-it-works" className="text-xs font-mono text-muted-foreground hover:text-foreground transition-colors ml-auto">Full PCM Portfolio →</Link>
        </div>

        <LandingModal
          open={modalOpen}
          onClose={() => setModalOpen(false)}
          title="Deployment Authorization"
          subtitle="FAM-DP · GP-#397–#400 · Nucleus AI Governance Chain"
          accent="rose"
          items={[
            { label: "AUTH-CR", desc: "Authorization Receipt — the machine-verifiable ATO artifact: who approved the AI deployment, under what conditions, for how long, and with which cryptographic identity." },
            { label: "COND-CR", desc: "Conditional Authorization Receipt — satisfaction receipt for POAM conditions; deployment authorization is not valid until all COND-CR conditions are individually verified." },
            { label: "REVK-CR", desc: "Revocation Receipt — cryptographic kill switch triggered when EMRG-CR crosses safety thresholds; terminates AUTH-CR and logs the event to the governance archive." },
            { label: "INSP-CR", desc: "Inspection Re-Authorization Receipt — annual inspection receipt proving a standing deployment was re-evaluated by qualified principals and its AUTH-CR renewed." },
          ]}
        />
      </div>
    </div>
  );
}
