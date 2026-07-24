import { useState, useCallback } from "react";
import { Link } from "wouter";
import { PcmCellGrid } from "@/components/PcmCellGrid";
import {
  Search, ArrowRight, ShieldCheck, FileJson, Award,
  ChevronRight, AlertTriangle, CheckCircle2, ExternalLink,
  Clock, User, Layers, Play, RotateCcw, HardDrive, WifiOff,
} from "lucide-react";
import { PATENT_381, PATENT_382, PATENT_383, PATENT_384 } from "@/lib/patent";
import { ScrollReveal } from "@/components/ScrollReveal";
import { LandingModal } from "@/components/LandingModal";
import { PageMeta } from "@/components/PageMeta";

// ─── Web Crypto helpers ───────────────────────────────────────────────────────

const DEMO_KEY = new Uint8Array(32);

async function sha256hex(text: string): Promise<string> {
  const buf = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(text));
  return Array.from(new Uint8Array(buf)).map(b => b.toString(16).padStart(2, "0")).join("").slice(0, 16);
}

async function hmacHex(data: string): Promise<string> {
  const key = await crypto.subtle.importKey(
    "raw", DEMO_KEY, { name: "HMAC", hash: "SHA-256" }, false, ["sign"],
  );
  const buf = await crypto.subtle.sign("HMAC", key, new TextEncoder().encode(data));
  return Array.from(new Uint8Array(buf)).map(b => b.toString(16).padStart(2, "0")).join("").slice(0, 16);
}

// ─── Demo types & simulation ──────────────────────────────────────────────────

type EvidenceQuality = "CRYPTOGRAPHIC" | "FORENSIC" | "CLAIMED" | "ABSENT";

interface RetroArtifact {
  label: string;
  description: string;
  quality: EvidenceQuality;
  value: string;
}

interface DemoResult {
  // RPID
  artifacts: RetroArtifact[];
  rpidHash: string;
  gapDeclared: string;
  // FRWD
  ggufAtAudit: string;
  frwdRoot: string;
  frwdTs: string;
  // TDPA
  auditorId: string;
  siteFingerprint: string;
  tdpaReceipt: string;
  // Governed sessions (simulated)
  sessionCrtas: string[];
  // GCERT
  gcertPeriod: string;
  gcertRoot: string;
  divergenceEvents: number;
  durationMs: number;
}

const QUALITY_COLORS: Record<EvidenceQuality, string> = {
  CRYPTOGRAPHIC: "text-green-400 border-green-500/40 bg-green-500/8",
  FORENSIC:      "text-amber-300 border-amber-500/40 bg-amber-500/8",
  CLAIMED:       "text-orange-400 border-orange-500/40 bg-orange-500/8",
  ABSENT:        "text-red-400 border-red-500/40 bg-red-500/8",
};

async function runRetroGov(): Promise<DemoResult> {
  const t0 = performance.now();
  const deployTs  = "2025-04-01T08:00:00Z";
  const governTs  = "2025-07-16T09:15:00Z";
  const certTs    = "2025-07-16T09:15:30Z";
  const sessionId = "retro-demo-" + Math.random().toString(36).slice(2, 8);

  // ── RPID-CR: retroactive evidence collection ──────────────────────────────
  const modelFile = "hermes-3-llama-3.1-8b.Q4_K_M.gguf";
  const artifacts: RetroArtifact[] = [
    {
      label: "Ollama conversation history",
      description: "~840 turns exported from ~/.ollama/history",
      quality: "FORENSIC",
      value: await sha256hex("ollama-history-export-840-turns"),
    },
    {
      label: "Model pull timestamp",
      description: "ollama list → hermes3 pulled 2025-04-01",
      quality: "FORENSIC",
      value: "2025-04-01T07:42:11Z",
    },
    {
      label: "System prompt file",
      description: "Recovered from agent.py source — speculative",
      quality: "CLAIMED",
      value: await sha256hex("system-prompt-recovered-agent-py"),
    },
    {
      label: "Tool call audit logs",
      description: "Not found — no logging was configured",
      quality: "ABSENT",
      value: "—",
    },
    {
      label: "GGUF model file (current)",
      description: "File present at assessment time — Merkle verified",
      quality: "CRYPTOGRAPHIC",
      value: await sha256hex(modelFile + ":merkle-root"),
    },
    {
      label: "Process start timestamps",
      description: "Reconstructed from systemd journal entries",
      quality: "FORENSIC",
      value: await sha256hex("systemd-journal-process-starts"),
    },
  ];

  const rpidHash = await hmacHex(
    "rpid:" + artifacts.map(a => a.quality + ":" + a.value).join("|") +
    ":gap-from:" + deployTs + ":gap-to:" + governTs,
  );
  const gapDeclared = `${deployTs} → ${governTs}`;

  // ── FRWD-CR: forward governance insertion ────────────────────────────────
  const ggufAtAudit = await sha256hex(modelFile + ":merkle-root:audit-time");
  const frwdTs = governTs;
  const frwdRoot = await hmacHex(
    `frwd:${sessionId}:ts=${frwdTs}:gguf=${ggufAtAudit}:gap=${rpidHash}:installer=auditor-key-7a3f`,
  );

  // ── TDPA-CR: third-party audit receipt ──────────────────────────────────
  const auditorId = "GP-AUDIT-7A3F · Guardian Posse Assessor · Cert #NGA-2025-0441";
  const siteFingerprint = await sha256hex("apple-m3-pro-18gb-ram-macos-15.3-site-alpha");
  const tdpaReceipt = await hmacHex(
    `tdpa:auditor=${auditorId}:site=${siteFingerprint}:frwd=${frwdRoot}:rpid=${rpidHash}`,
  );

  // ── Governed sessions (simulated 3 sessions under LMGW-CR) ──────────────
  const sessionCrtas: string[] = [];
  let prev = frwdRoot;
  for (let i = 0; i < 3; i++) {
    const crta = await hmacHex(`lmgw:session${i}:prev=${prev}:output-hash:tool-chain`);
    sessionCrtas.push(crta);
    prev = crta;
  }

  // ── GCERT-CR: governance certification receipt ───────────────────────────
  const gcertPeriod = `${governTs} → ${certTs}`;
  const gcertRoot = await hmacHex(
    `gcert:period-start=${frwdRoot}:period-end=${sessionCrtas[2]}:sessions=3:divergence=0:certifier=${auditorId}`,
  );

  return {
    artifacts, rpidHash, gapDeclared,
    ggufAtAudit, frwdRoot, frwdTs,
    auditorId, siteFingerprint, tdpaReceipt,
    sessionCrtas, gcertPeriod, gcertRoot,
    divergenceEvents: 0,
    durationMs: Math.round(performance.now() - t0),
  };
}

// ─── Sub-components ───────────────────────────────────────────────────────────

function PatentBadge({ id, stage }: { id: string; stage: string }) {
  const c = stage === "submitted"
    ? "text-violet-400 border-violet-500/40 bg-violet-500/8"
    : "text-primary/70 border-primary/20 bg-primary/5";
  return <span className={`text-[13px] font-mono border rounded px-1.5 py-0.5 ${c}`}>{id} · {stage.toUpperCase()}</span>;
}

function QualityBadge({ q }: { q: EvidenceQuality }) {
  return (
    <span className={`text-[13px] font-mono border rounded px-1.5 py-0.5 ${QUALITY_COLORS[q]}`}>{q}</span>
  );
}

// ─── Invention data ───────────────────────────────────────────────────────────

const INVENTIONS = [
  {
    pcm: "PCM-CCLXVIII", id: "RPID-CR", gp: "GP-#381", patent: PATENT_381,
    icon: Search, color: "text-orange-400", border: "border-orange-500/30", bg: "bg-orange-500/5",
    title: "Retroactive Provenance Ingestion Descriptor",
    subtitle: "Honest quality-classified evidence bundle for the ungovernanced period",
    what: "A local AI agent deployed without governance has accumulated real sessions that a regulator must account for. Existing approaches ignore them (creating a false 'governed from day 0' narrative) or silently treat them as covered. RPID-CR defines a principled ingestion schema: collect available artifacts (Ollama history, model pull timestamps, system prompt files, process logs), classify each by evidence quality — CRYPTOGRAPHIC (hash-verified), FORENSIC (reconstructed from system logs), CLAIMED (asserted without verification), ABSENT (not recoverable) — and produce a declared-gap bundle that explicitly states what is known and what is not provably verified.",
    why: "Honest documentation of what cannot be proved is more useful to a regulator than silence, and more defensible than a coverage claim that cannot be substantiated. A regulator reviewing an RPID-CR bundle knows exactly where to probe — the FORENSIC and CLAIMED artifacts — rather than discovering the gap during an audit. This is the only principled way to handle the reality that most AI deployments start ungoverned.",
    claims: [
      "RPID.1 — retroactive artifact ingestion schema with quality tiers",
      "RPID.2 — evidence quality classification (CRYPTOGRAPHIC / FORENSIC / CLAIMED / ABSENT)",
      "RPID.3 — governance gap declaration with temporal bounds",
      "RPID.4 — GGUF-PR current-model check as forward-anchor point",
    ],
    standards: ["EO 14110 §4.2 · NIST AI RMF Govern 1.4", "NIST SP 800-53 AU-12 · OMB M-24-10", "FISMA incident documentation requirements"],
  },
  {
    pcm: "PCM-CCLXIX", id: "FRWD-CR", gp: "GP-#382", patent: PATENT_382,
    icon: Clock, color: "text-cyan-300", border: "border-cyan-500/30", bg: "bg-cyan-500/5",
    title: "Forward Governance Insertion Receipt",
    subtitle: "The only honest way to start a CRTA chain mid-deployment — gap declaration is mandatory",
    what: "A governance wrapper installed mid-deployment must formally demarcate the boundary without misrepresenting prior sessions. FRWD-CR defines the governance insertion primitive: the CRTA chain root is initialized with explicit first-class components — installer-signed installation timestamp, GGUF-PR receipt for the model currently loaded, and a mandatory governance gap declaration binding the unattested period [T_deploy, T_govern). The gap is not hidden or optional — it is baked into every FRWD-CR chain root. From T_govern forward, all sessions are governed under this root.",
    why: "Every governance framework that allows retroactive coverage claims creates a liability: an auditor can later challenge whether sessions before the governance start were actually governed. FRWD-CR closes this by making the gap declaration cryptographically inseparable from the chain root. A compliance report can truthfully state the exact governed/ungoverned boundary with a verifiable receipt. The gap declaration is evidence of honesty, not of weakness.",
    claims: [
      "FRWD.1 — installation timestamp anchoring with installer signature",
      "FRWD.2 — gap declaration as mandatory, non-optional chain root component",
      "FRWD.3 — GGUF-PR model identity at insertion point",
      "FRWD.4 — installer identity binding (human auditor, automated scanner, or third-party)",
    ],
    standards: ["EO 14110 §4.2 · NIST AI RMF Govern 6.2", "NIST SP 800-53 CA-7 · OMB M-24-10 §III.C", "FedRAMP Rev5 CONMON-1 · DoD AI Principle #5"],
  },
  {
    pcm: "PCM-CCLXX", id: "TDPA-CR", gp: "GP-#383", patent: PATENT_383,
    icon: User, color: "text-violet-400", border: "border-violet-500/30", bg: "bg-violet-500/5",
    title: "Third-Party Deployment Audit Receipt",
    subtitle: "An IG or external assessor governs a deployment they didn't build",
    what: "The original deployer of a local AI agent may be unwilling or unable to install a governance wrapper themselves. An external auditor — Inspector General office, compliance firm, government assessor — needs to establish governance and chain of custody without the deployer's cooperation. TDPA-CR defines the third-party audit installation receipt: the auditor performs a site assessment (hardware fingerprint, model identity via GGUF-PR, system prompt discovery, tool configuration), installs the wrapper, and issues a receipt binding auditor identity and credentials, assessment timestamp, FRWD-CR chain root, and RPID-CR gap bundle reference.",
    why: "Federal IGs have authority to audit AI deployments but no standard mechanism to govern them. TDPA-CR creates that mechanism. A TDPA receipt submitted to a regulatory body proves that an independent third party established governance over a specific deployment from a specific moment — with verifiable chain of custody. This is the audit pathway for the DoD, GSA, and agency IGs who need to govern AI systems they didn't procure.",
    claims: [
      "TDPA.1 — auditor identity binding (public key + credential assertion)",
      "TDPA.2 — site assessment snapshot (hardware/model/config at audit time)",
      "TDPA.3 — FRWD-CR chain root integration",
      "TDPA.4 — RPID-CR gap bundle reference for historical record",
    ],
    standards: ["EO 14110 §4.2 · NIST AI RMF Govern 5.2", "NIST SP 800-53 CA-2 · DoD IG audit standards", "OMB Circular A-123 · FedRAMP 3PAO requirements"],
  },
  {
    pcm: "PCM-CCLXXI", id: "GCERT-CR", gp: "GP-#384", patent: PATENT_384,
    icon: Award, color: "text-green-400", border: "border-green-500/30", bg: "bg-green-500/5",
    title: "Governance Certification Receipt",
    subtitle: "The first standard credential for a certified 'Nucleus-Governed' local AI deployment",
    what: "There is no standardized credential for 'this local AI agent deployment was governed during this period.' A deployer who operated under LMGW-CR + AICE-CR for a declared period cannot produce a verifiable certification analogous to a FedRAMP ATO for their local agent. GCERT-CR defines the governance certification receipt: binds the governed period [T_govern, T_cert], chain CRTA roots at start and end, the AICE-CR compliance envelope in force, session count and coverage, any recorded AICE.2 divergence events with chain proofs, and the certifier identity. Integrates with TDPA-CR for third-party certifications.",
    why: "The market for certified AI deployments is emerging. Federal contractors who can produce a GCERT-CR receipt have a verifiable answer to 'how do you govern your AI?' that a procurement officer can evaluate — not a policy document, not a checkbox, but a cryptographic receipt with a specific period, a specific model, and a specific compliance envelope. This is the basis for a 'Nucleus-Governed AI' certification credential — the first of its kind for local agent deployments.",
    claims: [
      "GCERT.1 — governance period binding (start/end CRTA chain roots)",
      "GCERT.2 — compliance envelope reference (AICE-CR hash)",
      "GCERT.3 — session coverage and divergence event binding",
      "GCERT.4 — certifier identity and TDPA-CR integration",
    ],
    standards: ["EO 14110 §4.2 · NIST AI RMF Govern 1.7", "NIST SP 800-53 CA-6 · OMB M-24-10", "FedRAMP ATO equivalence precedent · DoD AI Principle #5"],
  },
];

// ─── Live demo ────────────────────────────────────────────────────────────────

type DemoStep = "idle" | "rpid" | "frwd" | "tdpa" | "sessions" | "gcert";

const STEP_ORDER: DemoStep[] = ["rpid", "frwd", "tdpa", "sessions", "gcert"];
const STEP_LABELS: Record<DemoStep, string> = {
  idle: "",
  rpid: "RPID-CR — Retroactive evidence",
  frwd: "FRWD-CR — Governance insertion",
  tdpa: "TDPA-CR — Third-party receipt",
  sessions: "Governed sessions (LMGW-CR)",
  gcert: "GCERT-CR — Certification",
};

function RetroGovDemo() {
  const [result, setResult] = useState<DemoResult | null>(null);
  const [running, setRunning] = useState(false);
  const [step, setStep] = useState<DemoStep>("idle");
  const [activeStep, setActiveStep] = useState<DemoStep>("rpid");

  const run = useCallback(async () => {
    setRunning(true);
    setResult(null);
    setStep("rpid");
    await new Promise(r => setTimeout(r, 300));
    const r = await runRetroGov();
    for (const s of STEP_ORDER) {
      setStep(s);
      await new Promise(resolve => setTimeout(resolve, 400));
    }
    setResult(r);
    setActiveStep("rpid");
    setRunning(false);
  }, []);

  const reset = useCallback(() => {
    setResult(null);
    setStep("idle");
    setActiveStep("rpid");
  }, []);

  return (
    <div className="rounded-xl border border-border/50 bg-card/60 overflow-hidden">
      <div className="px-5 py-4 border-b border-border/30 flex items-center justify-between gap-4 flex-wrap">
        <div>
          <div className="flex items-center gap-2 mb-1 flex-wrap">
            <span className="text-xs font-mono text-primary uppercase tracking-widest">Live Demo</span>
            <span className="text-[13px] font-mono border border-orange-500/30 rounded px-1.5 py-0.5 text-orange-300/80 bg-orange-500/5">Post-deployment governance assessment</span>
          </div>
          <div className="text-sm text-muted-foreground">
            Simulates arriving at an already-running Hermes deployment: retroactive evidence, governance insertion, third-party audit, and certification
          </div>
        </div>
        <div className="flex items-center gap-2">
          <button onClick={reset} className="flex items-center gap-1.5 px-3 py-1.5 rounded text-xs font-mono border border-border/50 text-muted-foreground hover:text-foreground transition-colors">
            <RotateCcw className="w-3 h-3" /> Reset
          </button>
          <button
            onClick={run} disabled={running}
            className="flex items-center gap-1.5 px-3 py-1.5 rounded text-xs font-mono border border-orange-500/40 text-orange-300 bg-orange-500/8 hover:bg-orange-500/15 transition-colors disabled:opacity-50"
          >
            <Play className="w-3 h-3" /> {running ? "Assessing deployment..." : "Run governance assessment"}
          </button>
        </div>
      </div>

      {/* Timeline */}
      <div className="px-5 pt-5 pb-2">
        <div className="relative">
          <div className="flex items-center gap-0">
            {/* T_deploy */}
            <div className="text-center shrink-0">
              <div className="text-[13px] font-mono text-muted-foreground/50">T_deploy</div>
              <div className="text-[13px] font-mono text-muted-foreground/50">Apr 1</div>
              <div className="w-2.5 h-2.5 rounded-full bg-red-500/60 mx-auto mt-1" />
            </div>
            {/* GAP */}
            <div className="flex-1 relative mx-2">
              <div className="h-0.5 bg-red-500/20 w-full" />
              <div className="absolute inset-0 flex items-center justify-center">
                <div className={`text-[13px] font-mono px-2 py-0.5 rounded border transition-all duration-300 ${
                  running && (step === "rpid") ? "text-orange-300 border-orange-500/50 bg-orange-500/10" : "text-red-400/60 border-red-500/20"
                }`}>GOVERNANCE GAP · RPID-CR</div>
              </div>
            </div>
            {/* T_govern */}
            <div className="text-center shrink-0">
              <div className="text-[13px] font-mono text-muted-foreground/50">T_govern</div>
              <div className="text-[13px] font-mono text-muted-foreground/50">Jul 16</div>
              <div className={`w-3 h-3 rounded-full mx-auto mt-1 transition-all duration-300 ${
                result ? "bg-primary" : "bg-border/50"
              }`} />
            </div>
            {/* GOVERNED */}
            <div className="flex-1 relative mx-2">
              <div className={`h-0.5 transition-all duration-500 ${result ? "bg-primary/40" : "bg-border/20"}`} />
              <div className="absolute inset-0 flex items-center justify-center">
                <div className={`text-[13px] font-mono px-2 py-0.5 rounded border transition-all duration-300 ${
                  result ? "text-primary/80 border-primary/30 bg-primary/5" : "text-muted-foreground/30 border-border/20"
                }`}>GOVERNED · LMGW-CR</div>
              </div>
            </div>
            {/* T_cert */}
            <div className="text-center shrink-0">
              <div className="text-[13px] font-mono text-muted-foreground/50">T_cert</div>
              <div className="text-[13px] font-mono text-muted-foreground/50">Jul 16</div>
              <div className={`w-3 h-3 rounded-full mx-auto mt-1 transition-all duration-300 ${
                result ? "bg-green-500" : "bg-border/30"
              }`} />
            </div>
          </div>
        </div>
      </div>

      {/* Progress steps */}
      {(running || result) && (
        <div className="px-5 pb-3">
          <div className="flex gap-2 flex-wrap">
            {STEP_ORDER.map(s => {
              const idx = STEP_ORDER.indexOf(s);
              const currentIdx = STEP_ORDER.indexOf(step);
              const done = result !== null || currentIdx > idx;
              const active = step === s && running;
              return (
                <div key={s} className={`flex items-center gap-1.5 text-[13px] font-mono px-2 py-1 rounded border transition-all duration-300 ${
                  done ? "text-green-400 border-green-500/30 bg-green-500/5" :
                  active ? "text-primary border-primary/40 bg-primary/8" :
                  "text-muted-foreground/30 border-border/20"
                }`}>
                  {done ? <CheckCircle2 className="w-3 h-3" /> : <div className="w-3 h-3 rounded-full border border-current opacity-50" />}
                  {STEP_LABELS[s]}
                </div>
              );
            })}
          </div>
        </div>
      )}

      {!result && !running && (
        <div className="px-5 pb-6 text-center">
          <div className="text-sm text-muted-foreground pt-4">
            A Hermes 3 agent has been running since April 1 — no governance wrapper installed.<br />
            Press <span className="text-orange-300 font-mono">Run governance assessment</span> to simulate an auditor arriving today.
          </div>
        </div>
      )}

      {result && (
        <div className="px-5 pb-5">
          {/* Step tabs */}
          <div className="flex gap-1 flex-wrap mb-4 border-b border-border/20 pb-2">
            {STEP_ORDER.map(s => (
              <button
                key={s}
                onClick={() => setActiveStep(s)}
                className={`text-[13px] font-mono px-3 py-1.5 rounded-t transition-colors ${
                  activeStep === s
                    ? "text-primary bg-primary/10 border border-primary/30 border-b-card"
                    : "text-muted-foreground hover:text-foreground"
                }`}
              >
                {STEP_LABELS[s]}
              </button>
            ))}
          </div>

          {/* RPID tab */}
          {activeStep === "rpid" && (
            <div className="space-y-3">
              <div className="flex items-center gap-2">
                <AlertTriangle className="w-4 h-4 text-orange-400" />
                <span className="text-sm text-orange-300">Gap declared: {result.gapDeclared} — 3½ months of unattested sessions</span>
              </div>
              <div className="space-y-2">
                {result.artifacts.map((a, i) => (
                  <div key={i} className="rounded-lg border border-border/30 bg-background/60 px-4 py-3 flex items-start gap-3">
                    <QualityBadge q={a.quality} />
                    <div className="flex-1 min-w-0">
                      <div className="text-xs font-semibold text-foreground/80">{a.label}</div>
                      <div className="text-[13px] text-muted-foreground">{a.description}</div>
                    </div>
                    <div className="font-mono text-[13px] text-muted-foreground/50 shrink-0">{a.value !== "—" ? a.value : <span className="text-red-400/60">not found</span>}</div>
                  </div>
                ))}
              </div>
              <div className="rounded-lg border border-orange-500/20 bg-orange-500/5 px-4 py-3 font-mono text-xs">
                <div><span className="text-muted-foreground/50">RPID bundle hash:</span> <span className="text-orange-300">{result.rpidHash}</span></div>
                <div className="mt-1 text-orange-200/60">4/6 artifacts recoverable. 1 CRYPTOGRAPHIC, 3 FORENSIC, 1 CLAIMED, 1 ABSENT. Gap documented honestly.</div>
              </div>
            </div>
          )}

          {/* FRWD tab */}
          {activeStep === "frwd" && (
            <div className="space-y-3">
              <div className="flex items-center gap-2">
                <CheckCircle2 className="w-4 h-4 text-cyan-400" />
                <span className="text-sm text-cyan-300">Governance insertion receipt issued — CRTA chain starts here</span>
              </div>
              <div className="rounded-lg border border-border/30 bg-background/60 p-4 font-mono text-xs space-y-2 text-muted-foreground">
                <div><span className="text-muted-foreground/50">Insertion timestamp:</span> <span className="text-foreground/80">{result.frwdTs}</span></div>
                <div><span className="text-muted-foreground/50">GGUF at audit time:</span> <span className="text-cyan-300">{result.ggufAtAudit}</span></div>
                <div><span className="text-muted-foreground/50">Gap declaration ref:</span> <span className="text-orange-300">{result.rpidHash}</span></div>
                <div><span className="text-muted-foreground/50">Installer identity:</span> <span className="text-foreground/80">auditor-key-7a3f (GP Assessor)</span></div>
              </div>
              <div className="rounded-lg border border-cyan-500/20 bg-cyan-500/5 px-4 py-3 font-mono text-xs">
                <div><span className="text-muted-foreground/50">FRWD chain root:</span> <span className="text-cyan-300">{result.frwdRoot}</span></div>
              </div>
              <div className="text-xs text-muted-foreground bg-background/40 border border-border/20 rounded px-3 py-2">
                The gap declaration <span className="text-orange-300 font-mono">({result.rpidHash})</span> is a mandatory component of the FRWD chain root — not an annotation. Removing it breaks the chain. The boundary is cryptographically non-repudiable.
              </div>
            </div>
          )}

          {/* TDPA tab */}
          {activeStep === "tdpa" && (
            <div className="space-y-3">
              <div className="flex items-center gap-2">
                <CheckCircle2 className="w-4 h-4 text-violet-400" />
                <span className="text-sm text-violet-300">Third-party audit receipt issued — chain of custody established</span>
              </div>
              <div className="rounded-lg border border-border/30 bg-background/60 p-4 font-mono text-xs space-y-2 text-muted-foreground">
                <div><span className="text-muted-foreground/50">Auditor:</span> <span className="text-foreground/80">{result.auditorId}</span></div>
                <div><span className="text-muted-foreground/50">Site fingerprint:</span> <span className="text-violet-300">{result.siteFingerprint}</span></div>
                <div><span className="text-muted-foreground/50">FRWD chain root:</span> <span className="text-cyan-300">{result.frwdRoot}</span></div>
                <div><span className="text-muted-foreground/50">RPID bundle ref:</span> <span className="text-orange-300">{result.rpidHash}</span></div>
              </div>
              <div className="rounded-lg border border-violet-500/20 bg-violet-500/5 px-4 py-3 font-mono text-xs">
                <div><span className="text-muted-foreground/50">TDPA receipt:</span> <span className="text-violet-300">{result.tdpaReceipt}</span></div>
              </div>
              <div className="text-xs text-muted-foreground">
                This receipt can be submitted to a regulatory body as proof that Guardian Posse Assessor #NGA-2025-0441 established governance over this Hermes deployment on July 16 — regardless of whether the original deployer cooperated.
              </div>
            </div>
          )}

          {/* Sessions tab */}
          {activeStep === "sessions" && (
            <div className="space-y-3">
              <div className="text-sm text-muted-foreground">3 sessions governed under FRWD chain root after governance insertion</div>
              {result.sessionCrtas.map((crta, i) => (
                <div key={i} className="rounded-lg border border-primary/20 bg-primary/5 px-4 py-3 font-mono text-xs">
                  <div className="flex items-center gap-3">
                    <span className="text-muted-foreground/50">Session {i} CRTA:</span>
                    <span className="text-primary">{crta}</span>
                    <span className="ml-auto text-green-400 text-[13px]">COMPLIANT</span>
                  </div>
                </div>
              ))}
              <div className="text-xs text-muted-foreground">
                All 3 sessions chained from FRWD root <span className="font-mono text-cyan-300">{result.frwdRoot.slice(0,8)}…</span>. AICE-CR divergence events: <span className="text-green-400 font-mono">0</span>. Full audit trail from governance insertion forward.
              </div>
            </div>
          )}

          {/* GCERT tab */}
          {activeStep === "gcert" && (
            <div className="space-y-3">
              <div className="flex items-center gap-2">
                <Award className="w-4 h-4 text-green-400" />
                <span className="text-sm text-green-300">Governance certification receipt issued — "Nucleus-Governed AI" credential</span>
              </div>
              <div className="rounded-lg border border-green-500/20 bg-green-500/5 p-4 font-mono text-xs space-y-2 text-muted-foreground">
                <div><span className="text-muted-foreground/50">Governed period:</span> <span className="text-foreground/80">{result.gcertPeriod}</span></div>
                <div><span className="text-muted-foreground/50">Chain start root:</span> <span className="text-cyan-300">{result.frwdRoot}</span></div>
                <div><span className="text-muted-foreground/50">Chain end root:</span> <span className="text-primary">{result.sessionCrtas[2]}</span></div>
                <div><span className="text-muted-foreground/50">Sessions covered:</span> <span className="text-foreground/80">3 · 0 divergence events</span></div>
                <div><span className="text-muted-foreground/50">Certifier:</span> <span className="text-foreground/80">{result.auditorId}</span></div>
                <div><span className="text-muted-foreground/50">Gap acknowledged:</span> <span className="text-orange-300">Apr 1 → Jul 16 (RPID-CR documented)</span></div>
              </div>
              <div className="rounded-lg border border-green-500/30 bg-green-500/8 px-4 py-3 font-mono text-xs">
                <div><span className="text-muted-foreground/50">GCERT receipt:</span> <span className="text-green-400">{result.gcertRoot}</span></div>
              </div>
              <div className="rounded-lg border border-border/20 bg-background/40 px-4 py-3 text-xs text-muted-foreground">
                Generated in <span className="font-mono text-primary">{result.durationMs}ms</span>. This GCERT-CR receipt can be submitted to procurement officers, compliance reviewers, or regulatory bodies as a verifiable "Nucleus-Governed AI" credential — with the gap period honestly declared and the governed period cryptographically bounded.
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}

// ─── Main page ────────────────────────────────────────────────────────────────

export default function NucleusRetroGov() {
  const [openIdx, setOpenIdx] = useState<number | null>(0);
  const [modalOpen, setModalOpen] = useState(false);

  return (
    <div className="min-h-screen bg-background text-foreground relative overflow-hidden"><PcmCellGrid maxHeight={340} />
      <div className="max-w-5xl mx-auto px-4 sm:px-6 py-12 space-y-12">
        <PageMeta title="Retroactive & Third-Party Governance — FAM-RA · Guardian Posse" description="A principled framework for arriving at an already-running AI deployment, establishing chain of custody, and issuing a verifiable certification receipt." path="/nucleus-retro-gov" />

        {/* ── Hero ─────────────────────────────────────────────────── */}
        <div>
          <div className="flex flex-wrap gap-2 mb-5">
            <span className="text-[13px] font-mono border border-border/60 rounded px-1.5 py-0.5 text-muted-foreground">FAM-RA</span>
            <span className="text-[13px] font-mono border border-border/60 rounded px-1.5 py-0.5 text-muted-foreground">GUARDIAN POSSE IP</span>
            <PatentBadge id="GP-#381–#384" stage={PATENT_381.stage} />
            <span className="text-[13px] font-mono border border-primary/20 rounded px-1.5 py-0.5 text-primary/70 bg-primary/5">PCM-CCLXVIII–CCLXXI</span>
            <span className="text-[13px] font-mono border border-orange-500/30 rounded px-1.5 py-0.5 text-orange-300/80 bg-orange-500/5">Post-deployment · IG audit · certification</span>
          </div>

          <h1 className="text-3xl sm:text-4xl font-bold mb-3 leading-tight">
            Retroactive & Third-Party Governance Chain
          </h1>
          <p className="text-lg text-muted-foreground max-w-3xl mb-4">
            Governance for AI deployments you didn't build. A principled framework for arriving at an already-running local agent, establishing chain of custody, honestly documenting the ungoverned period, and issuing a verifiable certification — all without requiring the original deployer's cooperation.
          </p>

          {/* The core insight */}
          <div className="rounded-lg border border-amber-500/20 bg-amber-500/5 px-5 py-4 max-w-3xl mb-6">
            <div className="text-sm font-semibold text-amber-300 mb-2">The gap every AI governance framework ignores</div>
            <div className="text-sm text-muted-foreground space-y-1">
              <div>Every AI governance framework assumes you govern from day 0. The real world looks like this:</div>
              <div className="font-mono text-xs mt-2 space-y-0.5 text-muted-foreground/80">
                <div><span className="text-red-400">April 1:</span> Hermes 3 deployed on contractor laptop. No governance wrapper.</div>
                <div><span className="text-muted-foreground/50">April–July:</span> 840 conversations. 120 tool calls. 0 receipts. 0 audit trail.</div>
                <div><span className="text-amber-300">July 16:</span> IG arrives. Needs to govern it — starting today, and account for the past.</div>
              </div>
              <div className="mt-2">FAM-RA is the answer: honest, verifiable, third-party-installable.</div>
            </div>
          </div>

          <div className="flex flex-wrap gap-3">
            <Link href="/nucleus-local-agent" className="flex items-center gap-1.5 text-xs font-mono text-primary border border-primary/30 rounded px-3 py-1.5 hover:bg-primary/8 transition-colors">
              <HardDrive className="w-3.5 h-3.5" /> Local Agent Governance
            </Link>
            <Link href="/nucleus-ai-integrity" className="flex items-center gap-1.5 text-xs font-mono text-muted-foreground border border-border/50 rounded px-3 py-1.5 hover:border-border transition-colors">
              <Layers className="w-3.5 h-3.5" /> AI Integrity Chain
            </Link>
            <Link href="/neurpac-how-it-works" className="flex items-center gap-1.5 text-xs font-mono text-muted-foreground border border-border/50 rounded px-3 py-1.5 hover:border-border transition-colors">
              <ExternalLink className="w-3.5 h-3.5" /> Full PCM Portfolio
            </Link>
            <button onClick={() => setModalOpen(true)} className="flex items-center gap-1.5 text-xs font-mono text-amber-400 border border-amber-500/30 rounded px-3 py-1.5 hover:bg-amber-500/8 transition-colors ml-auto">
              <ExternalLink className="w-3.5 h-3.5" /> Retro Gov Brief ↗
            </button>
          </div>
        </div>

        <ScrollReveal>
        {/* ── Three pathways ────────────────────────────────────────── */}
        <div>
          <h2 className="text-xl font-bold mb-5">Three Real-World Pathways</h2>
          <div className="grid sm:grid-cols-3 gap-4">
            {[
              {
                icon: Search, color: "text-orange-400", border: "border-orange-500/30", bg: "bg-orange-500/5",
                title: "Retroactive Evidence",
                subtitle: "RPID-CR",
                desc: "You arrive at an already-running deployment. You collect what's there — conversation exports, model pull logs, config files — and produce an honest, quality-classified evidence bundle for the ungoverned period. NOT fake coverage. Explicitly declares what's CRYPTOGRAPHIC, FORENSIC, CLAIMED, or ABSENT.",
              },
              {
                icon: Clock, color: "text-cyan-300", border: "border-cyan-500/30", bg: "bg-cyan-500/5",
                title: "Forward Governance",
                subtitle: "FRWD-CR + TDPA-CR",
                desc: "Install the Nucleus wrapper today. The FRWD-CR chain root encodes the gap declaration as a mandatory, non-removable component. From this point forward, every session is governed. A TDPA-CR receipt establishes chain of custody even when the original deployer wasn't involved.",
              },
              {
                icon: Award, color: "text-green-400", border: "border-green-500/30", bg: "bg-green-500/5",
                title: "Governance Certification",
                subtitle: "GCERT-CR",
                desc: "After a governed period under AICE-CR, issue a GCERT-CR receipt: a verifiable 'Nucleus-Governed AI' credential binding the period, compliance envelope, session coverage, and certifier identity. Submittable to procurement officers and regulators — the first standard AI governance credential for local deployments.",
              },
            ].map(p => {
              const Icon = p.icon;
              return (
                <div key={p.title} className={`rounded-xl border ${p.border} ${p.bg} p-5 space-y-3`}>
                  <div className={`flex items-center gap-2 ${p.color}`}>
                    <Icon className="w-4 h-4" />
                    <span className="font-semibold text-sm">{p.title}</span>
                  </div>
                  <div className={`text-[13px] font-mono ${p.color} opacity-80`}>{p.subtitle}</div>
                  <div className="text-xs text-muted-foreground leading-relaxed">{p.desc}</div>
                </div>
              );
            })}
          </div>
        </div>
        </ScrollReveal>

        <ScrollReveal delay={60}>
        {/* ── Invention cards ──────────────────────────────────────── */}
        <div>
          <h2 className="text-xl font-bold mb-5">Four Novel Inventions</h2>
          <div className="space-y-3">
            {INVENTIONS.map((inv, i) => {
              const Icon = inv.icon;
              const open = openIdx === i;
              return (
                <div key={inv.id} className={`rounded-xl border ${inv.border} overflow-hidden`}>
                  <button
                    onClick={() => setOpenIdx(open ? null : i)}
                    className="w-full flex items-start gap-4 px-5 py-4 hover:bg-muted/5 transition-colors text-left"
                  >
                    <div className={`p-2 rounded-lg border ${inv.border} ${inv.bg} mt-0.5 shrink-0`}>
                      <Icon className={`w-4 h-4 ${inv.color}`} />
                    </div>
                    <div className="flex-1 min-w-0">
                      <div className="flex flex-wrap items-center gap-2 mb-1">
                        <span className={`text-[13px] font-mono border rounded px-1.5 py-0.5 ${inv.border} ${inv.bg} ${inv.color}`}>{inv.pcm}</span>
                        <span className={`text-[13px] font-mono ${inv.color}`}>{inv.id}</span>
                        <span className="text-[13px] font-mono text-muted-foreground">{inv.gp}</span>
                        <PatentBadge id={inv.gp} stage={inv.patent.stage} />
                      </div>
                      <div className="font-semibold text-foreground">{inv.title}</div>
                      <div className="text-sm text-muted-foreground">{inv.subtitle}</div>
                    </div>
                    <ChevronRight className={`w-4 h-4 text-muted-foreground mt-1 shrink-0 transition-transform duration-200 ${open ? "rotate-90" : ""}`} />
                  </button>
                  {open && (
                    <div className="px-5 pb-5 border-t border-border/20 space-y-4">
                      <div className="pt-4 space-y-2">
                        <div className="text-xs font-mono text-muted-foreground uppercase tracking-wider">What it does</div>
                        <p className="text-sm text-muted-foreground leading-relaxed">{inv.what}</p>
                      </div>
                      <div className="space-y-2">
                        <div className="text-xs font-mono text-muted-foreground uppercase tracking-wider">Why it matters</div>
                        <p className="text-sm text-muted-foreground leading-relaxed">{inv.why}</p>
                      </div>
                      <div className="grid sm:grid-cols-2 gap-4">
                        <div className="space-y-2">
                          <div className="text-xs font-mono text-muted-foreground uppercase tracking-wider">Claims</div>
                          <ul className="space-y-1">
                            {inv.claims.map(c => (
                              <li key={c} className="text-xs font-mono text-foreground/80 flex items-start gap-2">
                                <span className={`mt-0.5 ${inv.color}`}>·</span>{c}
                              </li>
                            ))}
                          </ul>
                        </div>
                        <div className="space-y-2">
                          <div className="text-xs font-mono text-muted-foreground uppercase tracking-wider">Standards</div>
                          <ul className="space-y-1">
                            {inv.standards.map(s => (
                              <li key={s} className="text-xs text-muted-foreground flex items-start gap-2">
                                <span className={`mt-0.5 ${inv.color}`}>·</span>{s}
                              </li>
                            ))}
                          </ul>
                        </div>
                      </div>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </div>

        {/* ── Live demo ────────────────────────────────────────────── */}
        <div>
          <h2 className="text-xl font-bold mb-2">Live Governance Assessment Simulation</h2>
          <p className="text-sm text-muted-foreground mb-5">
            Simulates an IG auditor arriving at a Hermes deployment that has been running ungoverned since April 1 — retroactive evidence collection, governance insertion, third-party audit receipt, governed sessions, and a GCERT-CR certification receipt.
          </p>
          <RetroGovDemo />
        </div>
        </ScrollReveal>

        <ScrollReveal delay={100}>
        {/* ── Evidence quality legend ──────────────────────────────── */}
        <div className="rounded-xl border border-border/40 bg-card/40 px-6 py-5 space-y-3">
          <div className="text-xs font-mono text-muted-foreground uppercase tracking-widest">RPID-CR evidence quality tiers</div>
          <div className="grid sm:grid-cols-2 gap-3">
            {([
              ["CRYPTOGRAPHIC", "Hash-verified at assessment time. File is present, Merkle tree computed, matches a known reference. This is the only tier that provides cryptographic assurance."],
              ["FORENSIC",      "Reconstructed from system artifacts — journal logs, timestamps, exported history. Real evidence but not hash-locked. Can be challenged."],
              ["CLAIMED",       "Asserted by the deployer without independent verification — 'we used this system prompt.' Documented but not verified. Highest audit scrutiny."],
              ["ABSENT",        "Not recoverable. Documented explicitly as a gap. An absent artifact is not evidence of a violation — it is evidence that the record cannot be made."],
            ] as [EvidenceQuality, string][]).map(([q, desc]) => (
              <div key={q} className="flex items-start gap-3">
                <QualityBadge q={q} />
                <div className="text-xs text-muted-foreground">{desc}</div>
              </div>
            ))}
          </div>
        </div>

        {/* ── The honest audit claim ───────────────────────────────── */}
        <div className="rounded-xl border border-primary/20 bg-primary/5 px-6 py-5">
          <div className="text-xs font-mono text-primary/60 uppercase tracking-widest mb-3">What a GCERT-CR enables a compliance officer to truthfully assert</div>
          <div className="font-mono text-xs text-foreground/80 space-y-1 leading-relaxed">
            <div>"Model identity: <span className="text-cyan-300">hermes-3-llama-3.1-8b.Q4_K_M.gguf</span> — verified by GGUF-PR Merkle receipt at assessment time."</div>
            <div>"Ungoverned period: <span className="text-orange-300">Apr 1 → Jul 16</span> — documented by RPID-CR bundle ({"{"}4/6 artifacts recovered, quality classified{"}"}). Not asserted as governed."</div>
            <div>"Governance start: <span className="text-primary">Jul 16</span> — FRWD-CR chain root with mandatory gap declaration. Third-party installer: <span className="text-violet-300">GP Assessor #NGA-2025-0441</span>."</div>
            <div>"Governed sessions from <span className="text-primary">Jul 16</span>: 3 sessions under AICE-CR compliance envelope. 0 divergence events. Full CRTA chain."</div>
            <div>"GCERT-CR receipt: <span className="text-green-400">verifiable, submittable, third-party signed.</span>"</div>
          </div>
          <div className="mt-3 text-xs text-muted-foreground">
            This is a materially stronger claim than "we have an AI governance policy" — and a materially more honest claim than pretending the ungoverned period never happened.
          </div>
        </div>
        </ScrollReveal>

        <ScrollReveal delay={120}>
        {/* ── Family summary ───────────────────────────────────────── */}
        <div className="rounded-xl border border-border/40 bg-card/40 px-6 py-5">
          <div className="text-xs font-mono text-muted-foreground uppercase tracking-widest mb-4">FAM-RA · Patent Summary</div>
          <div className="grid sm:grid-cols-2 gap-3">
            {INVENTIONS.map(inv => (
              <div key={inv.id} className="flex items-center gap-3">
                <span className={`text-[13px] font-mono border rounded px-1.5 py-0.5 ${inv.border} ${inv.bg} ${inv.color} shrink-0`}>{inv.pcm}</span>
                <span className={`text-xs font-mono ${inv.color}`}>{inv.id}</span>
                <span className="text-xs text-muted-foreground truncate">{inv.title}</span>
                <PatentBadge id={inv.gp} stage={inv.patent.stage} />
              </div>
            ))}
          </div>
          <div className="mt-4 pt-4 border-t border-border/20 text-xs text-muted-foreground">
            Stage: <span className="text-primary/70 font-mono">PREPARING</span>. Next free: <span className="font-mono text-primary/70">GP-#385 · PCM-CCLXXII</span>.
            FAM-RA completes the local governance arc: FAM-LA governs from day 0; FAM-RA covers everything that wasn't.
          </div>
        </div>
        </ScrollReveal>

        {/* ── Navigation ───────────────────────────────────────────── */}
        <div className="flex flex-wrap gap-3 pt-2 border-t border-border/20">
          <Link href="/nucleus-local-agent" className="text-xs font-mono text-muted-foreground hover:text-foreground transition-colors">
            ← Local Agent Governance
          </Link>
          <Link href="/nucleus-codec" className="text-xs font-mono text-muted-foreground hover:text-foreground transition-colors">
            Nucleus Codec Demo →
          </Link>
          <Link href="/neurpac-how-it-works" className="text-xs font-mono text-muted-foreground hover:text-foreground transition-colors ml-auto">
            Full PCM Portfolio →
          </Link>
        </div>
      </div>

      <LandingModal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title="Retroactive Governance — Federal Deployment Brief"
        badge="FAM-RA · GP-#381–#384 · PREPARING"
        accent="amber"
      >
        <p>FAM-RA is the governance answer for AI deployments you didn't build — principled retroactive evidence collection, honest gap declaration, third-party chain insertion, and a verifiable certification receipt, all without requiring the original deployer's cooperation.</p>
        <div className="space-y-3 mt-4">
          <div className="rounded-lg border border-amber-500/20 bg-amber-500/5 p-4 space-y-2">
            <div className="text-xs font-mono text-amber-300 uppercase tracking-wider mb-2">Four novel inventions</div>
            <div className="space-y-2 text-xs">
              <div><span className="font-mono text-amber-300">RPID-CR</span> — Retroactive provenance identification; classifies recovered artifacts as CRYPTOGRAPHIC, FORENSIC, CLAIMED, or ABSENT — honest quality tiers, not fake coverage</div>
              <div><span className="font-mono text-amber-300">FRWD-CR</span> — Forward governance insertion; chain root with mandatory gap declaration encoded so the ungoverned period cannot be removed or hidden</div>
              <div><span className="font-mono text-amber-300">TDPA-CR</span> — Third-party deployment authority; chain of custody receipt installable by an assessor without original deployer involvement</div>
              <div><span className="font-mono text-amber-300">GCERT-CR</span> — Governance certification receipt; verifiable "Nucleus-Governed AI" credential submittable to procurement officers and regulators</div>
            </div>
          </div>
          <div className="text-xs text-muted-foreground/60 font-mono">Satisfies: OMB M-24-10 §5.b · DoD CDAO AI Assessment · CMMC L2 CA.2.158</div>
        </div>
      </LandingModal>
    </div>
  );
}
