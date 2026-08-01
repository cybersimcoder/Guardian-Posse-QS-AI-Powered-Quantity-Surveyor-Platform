// PlatformAlignment.tsx — GP Platform Sovereignty Alignment Bridge
// GP-#1748 PSAB-CR · kojie.works CRM ↔ gpcybersecurity.com live relay sync
// SpiderClaw relay status · CM Plan pull · CybDoc push · alignment matrix

import { useState, useEffect, useCallback } from "react";
import { Link } from "wouter";
import { motion, AnimatePresence } from "framer-motion";
import {
  Globe, Radio, RefreshCw, CheckCircle2, AlertCircle, Wifi,
  WifiOff, Shield, GitBranch, FileText, Zap, Brain, Lock,
  ChevronDown, ChevronUp, ArrowRight, ExternalLink, Database,
  Activity, Clock, ShieldCheck, BarChart3, Send, Loader2,
} from "lucide-react";

// ── Helpers ───────────────────────────────────────────────────────────────────

function getApiBase() {
  const base = import.meta.env.BASE_URL ?? "/";
  const parts = base.replace(/\/$/, "").split("/");
  parts.pop();
  return parts.join("/") || "";
}

function nowIso() { return new Date().toISOString(); }
function fmtTime(iso: string) {
  return new Date(iso).toLocaleTimeString("en-US", { hour: "2-digit", minute: "2-digit", second: "2-digit" });
}

// ── Types ─────────────────────────────────────────────────────────────────────

type RelayStatus = "idle" | "fetching" | "ok" | "error";

interface RelayEndpoint {
  key: string;
  label: string;
  path: string;
  desc: string;
  cmRelevance: string;
  icon: React.ElementType;
  color: string;
}

interface EndpointState {
  status: RelayStatus;
  data: unknown;
  error?: string;
  lastChecked?: string;
  latencyMs?: number;
}

// ── Relay endpoint registry ───────────────────────────────────────────────────

const ENDPOINTS: RelayEndpoint[] = [
  {
    key: "manifest",
    label: "Platform Manifest",
    path: "/api/relay/gp/manifest",
    desc: "gpcybersecurity.com platform manifest — CI registry, service versions, proof surface hash.",
    cmRelevance: "Cross-platform CI identification — confirms gpcybersecurity.com's registered CIs match our ABL.",
    icon: FileText, color: "text-primary",
  },
  {
    key: "governance",
    label: "CM Governance",
    path: "/api/relay/gp/governance",
    desc: "CM governance posture from gpcybersecurity.com — CM Plan status, ECO count, baseline drift.",
    cmRelevance: "Primary CM Plan sync channel. Governance data feeds directly into the CRM CM Standards baseline.",
    icon: GitBranch, color: "text-violet-400",
  },
  {
    key: "ot-intelligence",
    label: "OT Intelligence",
    path: "/api/relay/gp/ot-intelligence",
    desc: "Operational Technology threat and posture intelligence from the GP OT monitoring stack.",
    cmRelevance: "OT posture feeds the CMMC SC.L1-3.13.1 coverage claim in contact pre-meeting briefs.",
    icon: Shield, color: "text-red-400",
  },
  {
    key: "pcm-telemetry",
    label: "PCM^RTOS Telemetry",
    path: "/api/relay/gp/pcm-telemetry",
    desc: "Real-time NeurPac / PCM^RTOS codec telemetry — latency, encapsulation count, relay integrity.",
    cmRelevance: "Telemetry receipts are CIs under CI-INF-003. Deviations trigger an automatic ECO in the CM record.",
    icon: Activity, color: "text-cyan-400",
  },
  {
    key: "portfolio",
    label: "GP Portfolio",
    path: "/api/relay/gp/portfolio",
    desc: "gpcybersecurity.com active project portfolio — client sectors, compliance states, delivery vehicles.",
    cmRelevance: "Portfolio sync enriches CRM deal records with cross-platform client context.",
    icon: BarChart3, color: "text-amber-400",
  },
];

// ── Alignment matrix ──────────────────────────────────────────────────────────

const ALIGNMENT = [
  {
    area: "Proof Surface",
    gpCyber: "220 CI checks gated in CI · SHA-256 deploy receipts · 10-lens crosswalk auditor · 5-vendor AI consensus · /proof live surface",
    crm: "CRTA receipt chain · verifier hash bundle · enclave egress guard · HMAC-keyed audit trail",
    bridge: "CRM CRTA chain → gpcybersecurity.com VeriGate² cross-validation. Both proof surfaces link to each other.",
    icon: ShieldCheck, color: "text-primary",
  },
  {
    area: "CMMC Compliance",
    gpCyber: "CMMC 2.0 gap assessment service · managed compliance automation · 110-practice mapping",
    crm: "CMMC evidence hub (110 practices) · pre-meeting brief with posture score · contact-level CMMC stage",
    bridge: "gpcybersecurity.com assessment results → CRM contact posture field. CRM evidence → assessment input package.",
    icon: Shield, color: "text-violet-400",
  },
  {
    area: "CM Plan / ECO",
    gpCyber: "Governance relay endpoint · CM posture tracking · baseline drift monitoring",
    crm: "CMII-aligned GP-CM-PLAN-001 · ECO/CO register · FBL/ABL/PBL/OBL baseline management · WOCO-CR + CHOR-CR + BSLN-CR receipts",
    bridge: "gpcybersecurity.com governance pull (/relay/gp/governance) syncs baseline drift into CRM CM Standards.",
    icon: GitBranch, color: "text-emerald-400",
  },
  {
    area: "Secure Comms",
    gpCyber: "Relay JWT authentication · HMAC-SHA256 signed API calls · TLS 1.3 all channels",
    crm: "ML-KEM-768 PQC channel · GP Relay bridge · Zapier/MCP/Slack sovereignty layer · SCSH-CR GP-#1743",
    bridge: "Both platforms terminate on the same GP Relay endpoint. CRM messages can be forwarded to gpcybersecurity.com via the existing relay JWT.",
    icon: Lock, color: "text-cyan-400",
  },
  {
    area: "Document Intelligence",
    gpCyber: "Contractor forensics API · /api/contractor-forensics/detect · corpus ingestion",
    crm: "Doc Intelligence Bridge (DICB-CR GP-#1746) · 5-engine DocDetective · CM records triage → register routing",
    bridge: "CRM DocDetective calls /api/contractor-forensics/detect directly. Full corpus analysis escalates to guardian-qs.",
    icon: Brain, color: "text-amber-400",
  },
  {
    area: "Sales Intelligence",
    gpCyber: "VeriGate provenance · Partner relay (careers bridge) · Zapier webhook ingestion",
    crm: "Pre-meeting brief with Hunter.io enrichment · CMMC posture scoring · Omega score · deal pipeline",
    bridge: "CRM brief generates → signed via VeriGate → published to gpcybersecurity.com partner portal.",
    icon: Zap, color: "text-orange-400",
  },
];

// ── EndpointCard ──────────────────────────────────────────────────────────────

function EndpointCard({ ep, state, onPoll }: {
  ep: RelayEndpoint;
  state: EndpointState;
  onPoll: () => void;
}) {
  const [open, setOpen] = useState(false);
  const { icon: Icon } = ep;

  const statusDot = {
    idle: "bg-muted-foreground",
    fetching: "bg-amber-400 animate-pulse",
    ok: "bg-emerald-400",
    error: "bg-red-400",
  }[state.status];

  const statusLabel = {
    idle: "not checked",
    fetching: "polling…",
    ok: `OK · ${state.latencyMs}ms`,
    error: state.error ?? "error",
  }[state.status];

  return (
    <div className="border border-border/50 bg-card/20">
      <div className="flex items-start gap-3 p-4">
        <Icon className={`w-4 h-4 shrink-0 mt-0.5 ${ep.color}`} />
        <div className="flex-1 min-w-0">
          <div className="flex items-center gap-2 flex-wrap">
            <span className="text-xs font-bold">{ep.label}</span>
            <span className="text-[9px] font-mono text-muted-foreground/60">{ep.path}</span>
          </div>
          <div className="flex items-center gap-2 mt-1">
            <div className={`w-1.5 h-1.5 rounded-full ${statusDot}`} />
            <span className="text-[10px] font-mono text-muted-foreground">{statusLabel}</span>
            {state.lastChecked && (
              <span className="text-[10px] font-mono text-muted-foreground/40">{fmtTime(state.lastChecked)}</span>
            )}
          </div>
        </div>
        <div className="flex gap-2 shrink-0">
          <button onClick={onPoll} disabled={state.status === "fetching"}
            className="text-[10px] font-mono border border-border/40 px-2 py-1 hover:border-primary/30 hover:text-primary transition-colors disabled:opacity-40">
            {state.status === "fetching" ? <Loader2 className="w-3 h-3 animate-spin" /> : "Poll"}
          </button>
          <button onClick={() => setOpen(o => !o)} className="text-muted-foreground hover:text-foreground transition-colors">
            {open ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
          </button>
        </div>
      </div>

      <AnimatePresence>
        {open && (
          <motion.div initial={{ height: 0, opacity: 0 }} animate={{ height: "auto", opacity: 1 }}
            exit={{ height: 0, opacity: 0 }} className="overflow-hidden border-t border-border/20">
            <div className="px-4 pb-4 pt-3 space-y-2">
              <p className="text-xs text-muted-foreground">{ep.desc}</p>
              <div className="border-l-2 border-primary/30 pl-3 text-xs text-muted-foreground/70 italic">
                CM: {ep.cmRelevance}
              </div>
              {state.status === "ok" && state.data != null && (
                <div className="border border-emerald-400/20 bg-emerald-400/5 p-3">
                  <div className="text-[9px] font-mono uppercase text-emerald-400/70 mb-1">Response</div>
                  <pre className="text-[10px] font-mono text-foreground/60 overflow-auto max-h-40 whitespace-pre-wrap">
                    {JSON.stringify(state.data as Record<string, unknown>, null, 2).slice(0, 800)}
                  </pre>
                </div>
              )}
              {state.status === "error" && (
                <div className="border border-red-400/20 bg-red-400/5 p-3 text-xs text-red-300 font-mono">
                  {state.error}
                </div>
              )}
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}

// ── AlignmentRow ──────────────────────────────────────────────────────────────

function AlignmentRow({ row }: { row: typeof ALIGNMENT[0] }) {
  const { icon: Icon } = row;
  return (
    <div className="border border-border/40 bg-card/10 overflow-hidden">
      <div className={`flex items-center gap-2 px-4 py-2 border-b border-border/30 ${row.color} bg-card/20`}>
        <Icon className="w-3.5 h-3.5" />
        <span className="text-[10px] font-mono font-bold uppercase tracking-wider">{row.area}</span>
      </div>
      <div className="grid sm:grid-cols-3 gap-0 divide-x divide-border/20">
        <div className="p-3 space-y-1">
          <div className="text-[9px] font-mono uppercase text-muted-foreground/50 mb-1">gpcybersecurity.com</div>
          <p className="text-xs text-muted-foreground leading-relaxed">{row.gpCyber}</p>
        </div>
        <div className="p-3 space-y-1">
          <div className="text-[9px] font-mono uppercase text-muted-foreground/50 mb-1">Guardian CRM</div>
          <p className="text-xs text-muted-foreground leading-relaxed">{row.crm}</p>
        </div>
        <div className="p-3 space-y-1">
          <div className="text-[9px] font-mono uppercase text-primary/70 mb-1">Bridge (SpiderClaw Relay)</div>
          <p className="text-xs text-muted-foreground/80 leading-relaxed italic">{row.bridge}</p>
        </div>
      </div>
    </div>
  );
}

// ── CybDoc Push ───────────────────────────────────────────────────────────────

function CybDocPush() {
  const [status, setStatus] = useState<"idle" | "pushing" | "ok" | "error">("idle");
  const [result, setResult] = useState<Record<string, unknown> | null>(null);

  async function push() {
    setStatus("pushing"); setResult(null);
    try {
      const res = await fetch(`${getApiBase()}/api/cyberdoc/push-gpcyber`, { method: "POST" });
      const data = await res.json() as Record<string, unknown>;
      setResult(data);
      setStatus(data.ok ? "ok" : "error");
    } catch (err: unknown) {
      setResult({ error: err instanceof Error ? err.message : String(err) });
      setStatus("error");
    }
  }

  return (
    <div className="border border-amber-400/30 bg-amber-400/5 p-5 space-y-3">
      <div className="flex items-center justify-between">
        <div className="space-y-1">
          <div className="text-[10px] font-mono uppercase tracking-widest text-amber-400 flex items-center gap-2">
            <Send className="w-3 h-3" /> CybDoc Push → gpcybersecurity.com
          </div>
          <p className="text-xs text-muted-foreground max-w-lg">
            Seals any pending CM documents in the CybDoc queue, compresses via Nucleus codec, and
            delivers them to the gpcybersecurity.com relay endpoint. Creates a cross-platform
            document delivery receipt.
          </p>
        </div>
        <button onClick={push} disabled={status === "pushing"}
          className="flex items-center gap-2 px-4 py-2 bg-amber-500 text-background text-xs font-bold font-mono uppercase hover:opacity-90 transition-opacity disabled:opacity-40 shrink-0">
          {status === "pushing" ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Send className="w-3.5 h-3.5" />}
          {status === "pushing" ? "Pushing…" : "Push Now"}
        </button>
      </div>
      {result && (
        <div className={`border p-3 text-xs font-mono ${status === "ok" ? "border-emerald-400/30 bg-emerald-400/5 text-emerald-300" : "border-red-400/30 bg-red-400/5 text-red-300"}`}>
          <pre className="whitespace-pre-wrap">{JSON.stringify(result, null, 2).slice(0, 400)}</pre>
        </div>
      )}
    </div>
  );
}

// ── Main Export ───────────────────────────────────────────────────────────────

export default function PlatformAlignment() {
  const [states, setStates] = useState<Record<string, EndpointState>>(
    Object.fromEntries(ENDPOINTS.map(ep => [ep.key, { status: "idle" as RelayStatus, data: null }]))
  );
  const [pollingAll, setPollingAll] = useState(false);
  const [lastSync, setLastSync] = useState<string | null>(null);
  const [cmGovernance, setCmGovernance] = useState<Record<string, unknown> | null>(null);

  const pollEndpoint = useCallback(async (ep: RelayEndpoint) => {
    setStates(prev => ({ ...prev, [ep.key]: { ...prev[ep.key], status: "fetching" } }));
    const t0 = Date.now();
    try {
      const res = await fetch(`${getApiBase()}${ep.path}`, { signal: AbortSignal.timeout(12_000) });
      const data = await res.json() as unknown;
      const latencyMs = Date.now() - t0;
      const lastChecked = nowIso();
      if (res.ok) {
        setStates(prev => ({ ...prev, [ep.key]: { status: "ok", data, latencyMs, lastChecked } }));
        if (ep.key === "governance") setCmGovernance(data as Record<string, unknown>);
      } else {
        const errBody = data as Record<string, unknown>;
        setStates(prev => ({
          ...prev,
          [ep.key]: {
            status: "error",
            data: null,
            error: `HTTP ${res.status} — ${errBody?.error ?? errBody?.detail ?? "auth or config required"}`,
            lastChecked,
          },
        }));
      }
    } catch (err: unknown) {
      setStates(prev => ({
        ...prev,
        [ep.key]: {
          status: "error",
          data: null,
          error: err instanceof Error ? err.message : "timeout / unreachable",
          lastChecked: nowIso(),
        },
      }));
    }
  }, []);

  async function pollAll() {
    setPollingAll(true);
    setLastSync(nowIso());
    await Promise.all(ENDPOINTS.map(ep => pollEndpoint(ep)));
    setPollingAll(false);
  }

  // Auto-poll on mount
  useEffect(() => { pollAll(); }, []); // eslint-disable-line react-hooks/exhaustive-deps

  const okCount = ENDPOINTS.filter(ep => states[ep.key]?.status === "ok").length;
  const errCount = ENDPOINTS.filter(ep => states[ep.key]?.status === "error").length;
  const overallOk = okCount === ENDPOINTS.length;
  const overallPartial = okCount > 0 && !overallOk;

  return (
    <div className="max-w-5xl mx-auto space-y-8">
      {/* Header */}
      <div className="space-y-2">
        <div className="flex items-center gap-3 flex-wrap">
          <div className="text-[10px] font-mono uppercase tracking-widest text-primary border border-primary/30 bg-primary/5 px-2.5 py-1">
            PSAB-CR · GP-#1748
          </div>
          <div className="text-[10px] font-mono uppercase tracking-widest border border-border/40 px-2.5 py-1 text-muted-foreground">
            SpiderClaw Relay
          </div>
          <a href="https://gpcybersecurity.com" target="_blank" rel="noreferrer"
            className="ml-auto flex items-center gap-1 text-[10px] font-mono text-primary border border-primary/30 px-2.5 py-1 hover:bg-primary/5 transition-colors">
            gpcybersecurity.com <ExternalLink className="w-3 h-3" />
          </a>
        </div>
        <h1 className="text-2xl font-bold tracking-tight flex items-center gap-3">
          <Globe className="w-6 h-6 text-primary" />
          Platform Alignment — GP Sovereignty Bridge
        </h1>
        <p className="text-sm text-muted-foreground max-w-2xl leading-relaxed">
          Live relay status and alignment matrix between <span className="text-foreground font-medium">Guardian CRM</span> (kojie.works) and
          {" "}<span className="text-foreground font-medium">Guardian Posse Cybersecurity</span> (gpcybersecurity.com).
          Both platforms watch each other's backs — shared proof surfaces, cross-validated CM baselines,
          and a single sovereign relay chain binding both.
        </p>
      </div>

      {/* Overall status bar */}
      <div className={`border p-4 flex items-center justify-between gap-4 ${overallOk ? "border-emerald-400/30 bg-emerald-400/5" : overallPartial ? "border-amber-400/30 bg-amber-400/5" : errCount === ENDPOINTS.length ? "border-red-400/30 bg-red-400/5" : "border-border/40 bg-card/20"}`}>
        <div className="flex items-center gap-3">
          {overallOk ? <Wifi className="w-4 h-4 text-emerald-400" /> : errCount === ENDPOINTS.length ? <WifiOff className="w-4 h-4 text-red-400" /> : <Radio className="w-4 h-4 text-amber-400 animate-pulse" />}
          <div>
            <div className="text-xs font-bold font-mono">
              {overallOk ? "ALL RELAY ENDPOINTS REACHABLE" : overallPartial ? `${okCount}/${ENDPOINTS.length} ENDPOINTS REACHABLE` : errCount === ENDPOINTS.length ? "RELAY UNREACHABLE — GP CREDENTIAL CHECK REQUIRED" : "CHECKING RELAY…"}
            </div>
            {lastSync && (
              <div className="text-[10px] font-mono text-muted-foreground/50 mt-0.5">
                Last sync: {fmtTime(lastSync)} · HMAC-SHA256 signed · KOJIE_API_KEY bound
              </div>
            )}
          </div>
        </div>
        <button onClick={pollAll} disabled={pollingAll}
          className="flex items-center gap-2 text-xs font-mono border border-border/50 px-3 py-1.5 hover:border-primary/40 hover:text-primary transition-colors disabled:opacity-40">
          <RefreshCw className={`w-3.5 h-3.5 ${pollingAll ? "animate-spin" : ""}`} /> Sync All
        </button>
      </div>

      {/* Live relay endpoints */}
      <div className="space-y-4">
        <div className="text-[11px] font-mono uppercase tracking-wider text-muted-foreground flex items-center gap-2 border-b border-border/40 pb-2">
          <Radio className="w-3.5 h-3.5" /> Live Relay Endpoints · gpcybersecurity.com → CRM
        </div>
        <div className="space-y-2">
          {ENDPOINTS.map(ep => (
            <EndpointCard key={ep.key} ep={ep} state={states[ep.key]}
              onPoll={() => pollEndpoint(ep)} />
          ))}
        </div>
      </div>

      {/* CM Governance sync panel */}
      <div className="space-y-4">
        <div className="text-[11px] font-mono uppercase tracking-wider text-muted-foreground flex items-center gap-2 border-b border-border/40 pb-2">
          <GitBranch className="w-3.5 h-3.5" /> CM Governance Sync · /relay/gp/governance
        </div>
        <div className={`border p-5 space-y-3 ${cmGovernance ? "border-violet-400/30 bg-violet-400/5" : "border-border/30 bg-card/10"}`}>
          {cmGovernance ? (
            <>
              <div className="text-[10px] font-mono uppercase text-violet-400 flex items-center gap-2">
                <CheckCircle2 className="w-3 h-3" /> CM Governance data received from gpcybersecurity.com
              </div>
              <pre className="text-[11px] font-mono text-foreground/70 whitespace-pre-wrap overflow-auto max-h-60 border border-border/30 bg-background/30 p-3">
                {JSON.stringify(cmGovernance, null, 2).slice(0, 1200)}
              </pre>
              <div className="flex gap-3">
                <Link href="/cm-standards" className="flex items-center gap-1.5 text-xs font-mono border border-violet-400/30 text-violet-400 px-3 py-1.5 hover:bg-violet-400/10 transition-colors">
                  Apply to CM Standards →
                </Link>
              </div>
            </>
          ) : states.governance?.status === "error" ? (
            <div className="space-y-3">
              <div className="flex items-center gap-2 text-xs text-amber-300">
                <AlertCircle className="w-4 h-4 shrink-0" />
                <span>gpcybersecurity.com governance endpoint not reachable from this environment. This is expected until GP_RELAY_ID and KOJIE_API_KEY are provisioned and gpcybersecurity.com has enabled the relay for this instance.</span>
              </div>
              <div className="border border-border/20 bg-card/10 p-4 space-y-2 text-xs text-muted-foreground">
                <div className="font-mono font-bold text-foreground/60 uppercase text-[10px]">What the governance sync delivers once live:</div>
                {[
                  "CM baseline drift count — how many ECOs gpcybersecurity.com has processed since last sync",
                  "Active compliance scan results — CMMC, NIST 800-171, SOC 2 findings ready to import as CRM contact notes",
                  "GP proof surface hash — cross-validates with our CRTA chain; any mismatch is a tamper signal",
                  "Platform CM Plan version — confirms both platforms are operating under the same GP-CM-PLAN-001 revision",
                  "SpiderClaw relay health — queue depth, last delivery timestamp, error count",
                ].map((item, i) => (
                  <div key={i} className="flex items-start gap-2">
                    <ArrowRight className="w-3 h-3 text-primary/50 shrink-0 mt-0.5" /> {item}
                  </div>
                ))}
              </div>
            </div>
          ) : (
            <div className="flex items-center gap-2 text-xs text-muted-foreground">
              <Loader2 className="w-4 h-4 animate-spin shrink-0" /> Polling governance endpoint…
            </div>
          )}
        </div>
      </div>

      {/* Alignment matrix */}
      <div className="space-y-4">
        <div className="text-[11px] font-mono uppercase tracking-wider text-muted-foreground flex items-center gap-2 border-b border-border/40 pb-2">
          <ShieldCheck className="w-3.5 h-3.5" /> Platform Alignment Matrix — Watching Each Other's Backs
        </div>
        <div className="space-y-2">
          {ALIGNMENT.map(row => <AlignmentRow key={row.area} row={row} />)}
        </div>
      </div>

      {/* CybDoc push */}
      <div className="space-y-4">
        <div className="text-[11px] font-mono uppercase tracking-wider text-muted-foreground flex items-center gap-2 border-b border-border/40 pb-2">
          <Send className="w-3.5 h-3.5" /> CybDoc Push · CRM → gpcybersecurity.com
        </div>
        <CybDocPush />
      </div>

      {/* Quick cross-links */}
      <div className="flex flex-wrap gap-3 border-t border-border/30 pt-6">
        <Link href="/cm-standards" className="flex items-center gap-2 text-xs font-mono border border-border/50 px-4 py-2 hover:border-primary/40 hover:text-primary transition-colors">
          <GitBranch className="w-3.5 h-3.5" /> CM Standards
        </Link>
        <Link href="/secure-comms" className="flex items-center gap-2 text-xs font-mono border border-border/50 px-4 py-2 hover:border-primary/40 hover:text-primary transition-colors">
          <Lock className="w-3.5 h-3.5" /> Secure Comms
        </Link>
        <Link href="/doc-intelligence" className="flex items-center gap-2 text-xs font-mono border border-border/50 px-4 py-2 hover:border-primary/40 hover:text-primary transition-colors">
          <Brain className="w-3.5 h-3.5" /> Doc Intelligence
        </Link>
        <Link href="/audit" className="flex items-center gap-2 text-xs font-mono border border-border/50 px-4 py-2 hover:border-primary/40 hover:text-primary transition-colors">
          <ShieldCheck className="w-3.5 h-3.5" /> Audit Trail
        </Link>
        <a href="https://gpcybersecurity.com/proof" target="_blank" rel="noreferrer"
          className="flex items-center gap-2 text-xs font-mono border border-border/50 px-4 py-2 hover:border-primary/40 hover:text-primary transition-colors">
          <Globe className="w-3.5 h-3.5" /> GP Proof Surface <ExternalLink className="w-3 h-3" />
        </a>
      </div>

      {/* PSAB-CR Receipt */}
      <div className="border border-primary/30 bg-primary/5 p-5 space-y-2">
        <div className="text-[10px] font-mono uppercase tracking-widest text-primary flex items-center gap-2">
          <Shield className="w-3 h-3" /> GP Invention Receipt · PSAB-CR · GP-#1748
        </div>
        <div className="text-sm font-semibold">Platform Sovereignty Alignment Bridge</div>
        <div className="text-xs text-muted-foreground leading-relaxed max-w-2xl">
          Live relay sync layer that maintains bidirectional posture alignment between the Guardian CRM
          (kojie.works) and gpcybersecurity.com — polling five relay endpoints, cross-validating CM
          baselines and proof surfaces, and enabling governed document delivery via the CybDoc push channel.
        </div>
        <div className="grid grid-cols-2 sm:grid-cols-5 gap-3 pt-2 text-[10px] font-mono">
          <div><span className="text-muted-foreground/60">GP#: </span>GP-#1748</div>
          <div><span className="text-muted-foreground/60">Stage: </span><span className="text-emerald-400">submitted</span></div>
          <div><span className="text-muted-foreground/60">Filed: </span>2026-08-01</div>
          <div><span className="text-muted-foreground/60">Auth: </span>HMAC-SHA256</div>
          <div><span className="text-muted-foreground/60">Next: </span>GP-#1749</div>
        </div>
      </div>
    </div>
  );
}
