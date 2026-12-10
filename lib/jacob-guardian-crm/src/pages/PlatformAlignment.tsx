// PlatformAlignment.tsx — GP Platform Sovereignty Alignment Bridge
// GP-#1748 PSAB-CR · kojie.works CRM ↔ gpcybersecurity.com live relay sync
// SpiderClaw relay status · CM Plan pull · CybDoc push · alignment matrix

import { useState, useEffect, useCallback, useRef } from "react";
import { Link } from "wouter";
import { SignInButton } from "@clerk/react";
import { useListCrmContacts } from "@workspace/api-client-react";
import { motion, AnimatePresence } from "framer-motion";
import {
  Globe, Radio, RefreshCw, CheckCircle2, AlertCircle, Wifi,
  WifiOff, Shield, GitBranch, FileText, Zap, Brain, Lock,
  ChevronDown, ChevronUp, ArrowRight, ExternalLink, Database,
  Activity, Clock, ShieldCheck, BarChart3, Send, Loader2,
  Inbox, History, Hash, SquareCheck, Square, AlertTriangle, Users,
} from "lucide-react";
import { getGpSessionToken, isClerkAuthEnabled, retryClerkSession, useGpAuthState } from "@/lib/gp-auth";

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

function authenticatedApiRequest(token: string, init: RequestInit = {}): RequestInit {
  const headers = new Headers(init.headers);
  headers.set("Accept", "application/json");
  headers.set("Authorization", `Bearer ${token}`);
  return { ...init, headers, credentials: "same-origin" };
}

async function parseProtectedResponse(response: Response, endpoint: string): Promise<unknown> {
  let body: unknown;
  try {
    body = await response.json();
  } catch {
    throw new Error(`${endpoint} returned invalid JSON (HTTP ${response.status}).`);
  }
  if (!response.ok) {
    const data = body && typeof body === "object" && !Array.isArray(body)
      ? body as Record<string, unknown>
      : {};
    const reason = typeof data.error === "string" ? data.error
      : typeof data.message === "string" ? data.message : `HTTP ${response.status}`;
    if (response.status === 401) throw new Error(`${endpoint}: CRM sign-in is required (401). ${reason}`);
    if (response.status === 403) throw new Error(`${endpoint}: this CRM account is not permitted (403). ${reason}`);
    throw new Error(`${endpoint} failed (HTTP ${response.status}). ${reason}`);
  }
  return body;
}

function isReadonlyV2Envelope(value: unknown, service: string): value is Record<string, unknown> {
  if (!value || typeof value !== "object" || Array.isArray(value)) return false;
  const envelope = value as Record<string, unknown>;
  return envelope.contractVersion === "gp-readonly-v2"
    && envelope.service === service
    && typeof envelope.tenantId === "string"
    && envelope.tenantId.trim().length > 0
    && typeof envelope.generatedAt === "string"
    && !Number.isNaN(Date.parse(envelope.generatedAt))
    && envelope.readOnly === true
    && envelope.data !== null
    && typeof envelope.data === "object"
    && !Array.isArray(envelope.data);
}

// ── Types ─────────────────────────────────────────────────────────────────────

type RelayStatus = "idle" | "fetching" | "ok" | "error";
type RelayErrorOrigin =
  | "local-auth"
  | "local-permission"
  | "upstream"
  | "configuration"
  | "transport"
  | "service-unavailable"
  | "receiver-incompatible";

interface RelayEndpoint {
  key: string;
  label: string;
  path: string;
  desc: string;
  cmRelevance: string;
  icon: React.ElementType;
  color: string;
  capabilityState?: "receiver_deployment_required";
}

interface EndpointState {
  status: RelayStatus;
  data: unknown;
  error?: string;
  errorOrigin?: RelayErrorOrigin;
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
    desc: "Real-time Nucleus / PCM^RTOS codec telemetry — latency, encapsulation count, relay integrity.",
    cmRelevance: "Proposed relationship: telemetry metadata could inform ECO review. Automatic ECO creation is not part of this read-only relay contract.",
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
  {
    key: "security-overview",
    label: "Security Overview",
    path: "/api/relay/gp/security-overview",
    desc: "Read-only global security overview metadata supplied by the GP receiver.",
    cmRelevance: "Security metadata read only; no scan, remediation, certification, or posture attestation is initiated.",
    icon: ShieldCheck, color: "text-emerald-400", capabilityState: "receiver_deployment_required",
  },
  {
    key: "security-alerts",
    label: "Security Alerts",
    path: "/api/relay/gp/security-alerts",
    desc: "Read-only global alert metadata supplied by the GP receiver.",
    cmRelevance: "Displays receiver-provided metadata only; this CRM does not dispatch or contain alerts.",
    icon: AlertTriangle, color: "text-red-400", capabilityState: "receiver_deployment_required",
  },
  {
    key: "security-capabilities",
    label: "Security Capabilities",
    path: "/api/relay/gp/security-capabilities",
    desc: "Read-only capability catalog metadata supplied by the GP receiver.",
    cmRelevance: "Capability descriptions are informational and do not install or invoke security tools.",
    icon: Brain, color: "text-violet-400", capabilityState: "receiver_deployment_required",
  },
  {
    key: "compliance-posture",
    label: "Compliance Posture",
    path: "/api/relay/gp/compliance-posture",
    desc: "Read-only compliance posture metadata supplied by the GP receiver.",
    cmRelevance: "Metadata display only; it does not run assessments or certify compliance.",
    icon: Lock, color: "text-cyan-400", capabilityState: "receiver_deployment_required",
  },
  {
    key: "threat-intelligence",
    label: "Threat Intelligence",
    path: "/api/relay/gp/threat-intelligence",
    desc: "Read-only threat intelligence metadata supplied by the GP receiver.",
    cmRelevance: "Informational metadata only; no response, dispatch, or containment action is performed.",
    icon: AlertCircle, color: "text-amber-400", capabilityState: "receiver_deployment_required",
  },
];

interface RelayServiceCatalog {
  status: "loading" | "ready" | "legacy-fallback" | "error";
  protocolMode: "legacy-hmac" | "gp-readonly-v2";
  services: Record<string, { capabilityState: string; protocol: "legacy-hmac" | "gp-readonly-v2" }>;
  error?: string;
  errorOrigin?: RelayErrorOrigin;
}

function normalizeRelayProtocol(value: unknown): RelayServiceCatalog["protocolMode"] | null {
  if (typeof value !== "string") return null;
  const normalized = value.toLowerCase().trim().replace(/_/g, "-");
  if (normalized === "gp-readonly-v2") return "gp-readonly-v2";
  if (normalized === "legacy-hmac") return "legacy-hmac";
  return null;
}

function parseProtocolMode(catalog: Record<string, unknown>): RelayServiceCatalog["protocolMode"] {
  const protocol = catalog.protocol;
  if (typeof protocol === "string") return normalizeRelayProtocol(protocol) ?? "legacy-hmac";
  if (protocol && typeof protocol === "object" && !Array.isArray(protocol)) {
    const fields = protocol as Record<string, unknown>;
    for (const key of ["active", "current", "mode", "selected", "default"]) {
      const mode = normalizeRelayProtocol(fields[key]);
      if (mode) return mode;
    }
  }
  for (const key of ["activeProtocol", "protocolMode", "defaultProtocol"]) {
    const mode = normalizeRelayProtocol(catalog[key]);
    if (mode) return mode;
  }
  return "legacy-hmac";
}

function parseRelayServiceCatalog(value: unknown): RelayServiceCatalog | null {
  if (!value || typeof value !== "object" || Array.isArray(value)) return null;
  const body = value as Record<string, unknown>;
  if (body.contractVersion !== "gp-readonly-v2" || body.readOnly !== true || !Array.isArray(body.services)) return null;
  const services: Record<string, { capabilityState: string; protocol: "legacy-hmac" | "gp-readonly-v2" }> = {};
  for (const service of body.services) {
    if (!service || typeof service !== "object" || Array.isArray(service)) continue;
    const entry = service as Record<string, unknown>;
    const protocol = normalizeRelayProtocol(entry.protocol);
    if (typeof entry.id === "string" && typeof entry.capabilityState === "string" && protocol) {
      services[entry.id] = { capabilityState: entry.capabilityState, protocol };
    }
  }
  return {
    status: "ready",
    protocolMode: parseProtocolMode(body),
    services,
  };
}

const LEGACY_SERVICE_IDS = new Set(["manifest", "governance", "ot-intelligence", "pcm-telemetry", "portfolio"]);
const EXPANSION_SERVICE_IDS = new Set([
  "security-overview",
  "security-alerts",
  "security-capabilities",
  "compliance-posture",
  "threat-intelligence",
]);

function endpointCapabilityState(ep: RelayEndpoint, catalog: RelayServiceCatalog): string {
  if (catalog.status === "loading") return "catalog_loading";
  if (catalog.status === "error") return "catalog_access_error";
  return catalog.services[ep.key]?.capabilityState
    ?? ep.capabilityState
    ?? (catalog.status === "legacy-fallback" && LEGACY_SERVICE_IDS.has(ep.key) ? "legacy_read_configured" : "configuration_required");
}

function isV2ServiceConfigured(state: string): boolean {
  return /^gp[-_]readonly[-_]v2[-_](?:configured|enabled|ready|read_configured)$/.test(state);
}

function getPollableEndpoints(catalog: RelayServiceCatalog): RelayEndpoint[] {
  if (catalog.status === "legacy-fallback") {
    return ENDPOINTS.filter(ep => LEGACY_SERVICE_IDS.has(ep.key));
  }
  if (catalog.status !== "ready") return [];
  return ENDPOINTS.filter(ep => {
    const state = endpointCapabilityState(ep, catalog);
    const service = catalog.services[ep.key];
    if (!service) return false;
    if (LEGACY_SERVICE_IDS.has(ep.key)) {
      return service.protocol === "legacy-hmac" && state === "legacy_read_configured";
    }
    return catalog.protocolMode === "gp-readonly-v2"
      && service.protocol === "gp-readonly-v2"
      && isV2ServiceConfigured(state);
  });
}

function endpointProtocol(ep: RelayEndpoint, catalog: RelayServiceCatalog): "legacy-hmac" | "gp-readonly-v2" | null {
  if (catalog.status === "legacy-fallback" && LEGACY_SERVICE_IDS.has(ep.key)) return "legacy-hmac";
  return catalog.services[ep.key]?.protocol ?? null;
}

function legacyFallbackCatalog(error?: string): RelayServiceCatalog {
  return {
    status: "legacy-fallback",
    protocolMode: "legacy-hmac",
    services: {},
    error,
  };
}

// ── Alignment matrix ──────────────────────────────────────────────────────────

const ALIGNMENT = [
  {
    area: "Proof Surface",
    gpCyber: "220 CI checks gated in CI · SHA-256 deploy receipts · 10-lens crosswalk auditor · 5-vendor AI consensus · /proof live surface",
    crm: "CRTA receipt chain · verifier hash bundle · enclave egress guard · HMAC-keyed audit trail",
    bridge: "Proposal: CRM CRTA chain ↔ gpcybersecurity.com VeriGate² cross-validation; this relay contract does not establish or verify that link.",
    icon: ShieldCheck, color: "text-primary",
  },
  {
    area: "CMMC Compliance",
    gpCyber: "CMMC 2.0 gap assessment service · managed compliance automation · 110-practice mapping",
    crm: "CMMC evidence hub (110 practices) · pre-meeting brief with posture score · contact-level CMMC stage",
    bridge: "Proposal: map gpcybersecurity.com assessment metadata to CRM contact posture and prepare CRM evidence for assessment input.",
    icon: Shield, color: "text-violet-400",
  },
  {
    area: "CM Plan / ECO",
    gpCyber: "Governance relay endpoint · CM posture tracking · baseline drift monitoring",
    crm: "CMII-aligned GP-CM-PLAN-001 · ECO/CO register · FBL/ABL/PBL/OBL baseline management · WOCO-CR + CHOR-CR + BSLN-CR receipts",
    bridge: "Proposal: use governance metadata from /api/relay/gp/governance to inform CRM CM Standards review; no automatic sync occurs here.",
    icon: GitBranch, color: "text-emerald-400",
  },
  {
    area: "Secure Comms",
    gpCyber: "Relay JWT authentication · HMAC-SHA256 signed API calls · TLS 1.3 all channels",
    crm: "ML-KEM-768 PQC channel · GP Relay bridge · Zapier/MCP/Slack sovereignty layer · SCSH-CR GP-#1743",
    bridge: "Proposed integration: route CRM messages through GP Relay; these read-only services do not forward messages.",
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
    bridge: "Proposed integration: sign a CRM brief with VeriGate and publish it to the GP partner portal.",
    icon: Zap, color: "text-orange-400",
  },
];

// ── EndpointCard ──────────────────────────────────────────────────────────────

function EndpointCard({ ep, state, onPoll, canPoll, capabilityState, protocol }: {
  ep: RelayEndpoint;
  state: EndpointState;
  onPoll: () => void;
  canPoll: boolean;
  capabilityState: string;
  protocol: "legacy-hmac" | "gp-readonly-v2" | null;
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
    ok: `READ SUCCEEDED · ${state.latencyMs}ms`,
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
            {protocol && <span className="text-[9px] font-mono uppercase text-muted-foreground/50">{protocol}</span>}
          </div>
          <div className="flex items-center gap-2 mt-1">
            <div className={`w-1.5 h-1.5 rounded-full ${statusDot}`} />
            <span data-testid={`status-relay-endpoint-${ep.key}`} className="text-[10px] font-mono text-muted-foreground">{statusLabel}</span>
            <span className="text-[9px] font-mono uppercase text-muted-foreground/50">read-only GET</span>
            {state.lastChecked && (
              <span className="text-[10px] font-mono text-muted-foreground/40">{fmtTime(state.lastChecked)}</span>
            )}
          </div>
          {capabilityState !== "legacy_read_configured" && (
            <div data-testid={`status-relay-capability-${ep.key}`} className="mt-1 text-[9px] font-mono uppercase text-amber-300">
              {capabilityState === "receiver_deployment_required"
                ? "Receiver deployment required"
                : capabilityState === "configuration_required"
                ? "Relay configuration required"
                : capabilityState === "catalog_loading"
                ? "Reading service catalog"
                : capabilityState === "catalog_access_error"
                ? "Service catalog access required"
                : isV2ServiceConfigured(capabilityState)
                ? "GP read-only v2 configured"
                : capabilityState.replace(/_/g, " ")}
            </div>
          )}
        </div>
        <div className="flex gap-2 shrink-0">
          <button onClick={onPoll} disabled={!canPoll || state.status === "fetching"}
            data-testid={`button-relay-poll-${ep.key}`}
            className="text-[10px] font-mono border border-border/40 px-2 py-1 hover:border-primary/30 hover:text-primary transition-colors disabled:opacity-40">
            {state.status === "fetching" ? <Loader2 className="w-3 h-3 animate-spin" /> : "Poll"}
          </button>
          <button onClick={() => setOpen(o => !o)} aria-expanded={open}
            aria-label={`${open ? "Hide" : "Show"} ${ep.label} details`}
            data-testid={`button-relay-details-${ep.key}`}
            className="text-muted-foreground hover:text-foreground transition-colors">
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
              <div className="text-[10px] font-mono uppercase text-muted-foreground/60">
                Service capability: {capabilityState.replace(/_/g, " ")}
              </div>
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
      <div className="grid sm:grid-cols-3 gap-0 divide-y sm:divide-y-0 sm:divide-x divide-border/20">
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

function ContactRescanPanel({ principal }: { principal: string }) {
  const auth = useGpAuthState();
  const token = auth.status === "ready" && auth.token && getGpSessionToken() === auth.token ? auth.token : null;
  const contactsQuery = useListCrmContacts({}, {
    request: token ? {
      headers: { Authorization: `Bearer ${token}` },
      credentials: "same-origin",
    } : undefined,
    query: {
      enabled: token !== null,
      queryKey: ["/api/crm/contacts", { principal }],
      gcTime: 0,
      retry: false,
    },
  });
  const contacts = contactsQuery.data;
  const [selectedId, setSelectedId] = useState<number | null>(null);
  const [status, setStatus] = useState<"idle" | "scanning" | "ok" | "error">("idle");
  const [result, setResult] = useState<Record<string, unknown> | null>(null);
  const scanController = useRef<AbortController | null>(null);

  useEffect(() => () => scanController.current?.abort(), []);

  async function runScan() {
    if (!selectedId || !token || auth.status !== "ready") return;
    scanController.current?.abort();
    const controller = new AbortController();
    scanController.current = controller;
    setStatus("scanning"); setResult(null);
    try {
      const res = await fetch(
        `${getApiBase()}/api/crm/contacts/${selectedId}/compliance-scan`,
        authenticatedApiRequest(token, { method: "POST", signal: controller.signal }),
      );
      const body = await parseProtectedResponse(res, "Contact compliance scan");
      if (!body || typeof body !== "object" || Array.isArray(body)) {
        throw new Error("Contact compliance scan returned an invalid JSON response.");
      }
      const data = body as Record<string, unknown>;
      setResult(data);
      setStatus(data.ok === false || typeof data.error === "string" ? "error" : "ok");
    } catch (err: unknown) {
      if (controller.signal.aborted) return;
      setResult({ error: err instanceof Error ? err.message : String(err) });
      setStatus("error");
    } finally {
      if (scanController.current === controller) scanController.current = null;
    }
  }

  const selectedContact = contacts?.find(c => c.id === selectedId);

  return (
    <div className="border border-primary/20 bg-primary/5 p-5 space-y-4">
      <div className="flex items-center justify-between flex-wrap gap-3">
        <div className="space-y-1">
          <div className="text-[10px] font-mono uppercase tracking-widest text-primary flex items-center gap-2">
            <Shield className="w-3 h-3" /> Contact Compliance Re-scan → gpcybersecurity.com
          </div>
          <p className="text-xs text-muted-foreground max-w-lg">
            Run a fresh CMMC / NIST 800-171 gap assessment for any contact. Results are stored as a
            GP compliance note on the contact record and surfaced in their pre-meeting brief.
          </p>
        </div>
      </div>

      {/* Contact selector */}
      <div className="space-y-2">
        <div className="text-[9px] font-mono uppercase text-muted-foreground/50">Select Contact</div>
        {contactsQuery.isLoading ? (
          <div className="text-xs font-mono text-primary animate-pulse">Loading contacts…</div>
        ) : contactsQuery.isError ? (
          <div data-testid="contact-load-error" className="border border-red-400/30 bg-red-400/5 p-3 text-xs font-mono text-red-300">
            Contacts could not be loaded: {contactsQuery.error instanceof Error ? contactsQuery.error.message : String(contactsQuery.error)}
            <button onClick={() => void contactsQuery.refetch()} className="ml-2 underline underline-offset-2">Retry</button>
          </div>
        ) : (
          <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-1.5 max-h-40 overflow-y-auto pr-1">
            {contacts?.map(c => (
              <button
                key={c.id}
                onClick={() => { setSelectedId(c.id); setResult(null); setStatus("idle"); }}
                className={`text-left px-3 py-2 border text-[11px] font-mono transition-colors ${
                  selectedId === c.id
                    ? "border-primary bg-primary/10 text-foreground"
                    : "border-border/40 bg-background/30 text-muted-foreground hover:border-primary/30 hover:text-foreground"
                }`}
              >
                <div className="font-bold truncate">{c.firstName} {c.lastName}</div>
                <div className="opacity-60 truncate">{c.company ?? "—"}</div>
              </button>
            ))}
          </div>
        )}
      </div>

      <div className="flex flex-col sm:flex-row sm:items-center gap-3">
        <button
          onClick={runScan}
          disabled={!token || !selectedId || status === "scanning" || contactsQuery.isError}
          className="flex items-center justify-center sm:justify-start gap-2 px-4 py-2 bg-primary text-primary-foreground text-xs font-bold font-mono uppercase hover:opacity-90 transition-opacity disabled:opacity-40 w-full sm:w-auto min-h-[44px]"
        >
          {status === "scanning" ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Shield className="w-3.5 h-3.5" />}
          {status === "scanning" ? "Scanning…" : "Run Compliance Scan"}
        </button>
        {selectedContact && (
          <span className="text-[10px] font-mono text-muted-foreground text-center sm:text-left">
            {selectedContact.firstName} {selectedContact.lastName} · {selectedContact.company ?? "—"}
          </span>
        )}
      </div>

      {result && (
        <div className={`border p-3 text-xs font-mono space-y-1 ${status === "ok" ? "border-emerald-400/30 bg-emerald-400/5 text-emerald-300" : "border-red-400/30 bg-red-400/5 text-red-300"}`}>
          {status === "ok" && (result.scan as Record<string, unknown>) ? (
            <>
              <div className="flex items-center gap-2 font-bold">
                <CheckCircle2 className="w-3.5 h-3.5" />
                Scan complete · Risk Score: {(result.scan as any)?.riskScore} · Posture: {((result.scan as any)?.overallPosture ?? "—").toUpperCase()}
              </div>
              <div className="text-[10px] opacity-70">{(result as any)?.summary}</div>
              {selectedContact && (
                <Link
                  href={`/contacts/${selectedContact.id}`}
                  className="inline-flex items-center gap-1 mt-1 text-primary underline underline-offset-2 text-[10px]"
                >
                  View contact record →
                </Link>
              )}
            </>
          ) : (
            <div className="flex items-center gap-2">
              <AlertTriangle className="w-3.5 h-3.5" />
              {String((result as any)?.error ?? "Scan failed")}
            </div>
          )}
        </div>
      )}
    </div>
  );
}

// ── Types for CybDoc Queue ────────────────────────────────────────────────────

interface CybDocEntry {
  docId: string;
  docName: string;
  docType: string;
  fingerprint: string;
  submittedAt: string;
  riskScore: number | null;
  aiFlag: boolean | null;
  pushStatus: "pending" | "pushed" | "error";
  chainTag: string;
}

interface PushReceipt {
  pushId: string;
  ts: string;
  count: number;
  sealHmac: string;
  receiptHash: string;
  dest: string;
  relayId: string | null;
  docIds: string[];
  docNames: string[];
  status: "ok" | "error";
  httpStatus?: number;
}

// ── CybDoc Queue Panel ────────────────────────────────────────────────────────

function CybDocQueue() {
  const auth = useGpAuthState();
  const [docs, setDocs] = useState<CybDocEntry[]>([]);
  const [receipts, setReceipts] = useState<PushReceipt[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [pushStatus, setPushStatus] = useState<"idle" | "pushing" | "ok" | "error">("idle");
  const [pushResult, setPushResult] = useState<Record<string, unknown> | null>(null);
  const [showHistory, setShowHistory] = useState(false);
  const loadGeneration = useRef(0);
  const loadController = useRef<AbortController | null>(null);
  const pushController = useRef<AbortController | null>(null);

  const pending = docs.filter(d => d.pushStatus === "pending");
  const allSelected = pending.length > 0 && pending.every(d => selected.has(d.docId));

  const load = useCallback(async () => {
    const token = auth.status === "ready" && auth.token && getGpSessionToken() === auth.token ? auth.token : null;
    if (!token) {
      setDocs([]);
      setReceipts([]);
      setSelected(new Set());
      setLoadError("CRM session is not ready; the protected CybDoc queue was not requested.");
      setLoading(false);
      return;
    }
    loadController.current?.abort();
    const controller = new AbortController();
    loadController.current = controller;
    const generation = ++loadGeneration.current;
    const subject = auth.subject;
    const isCurrent = () => !controller.signal.aborted
      && generation === loadGeneration.current
      && auth.status === "ready"
      && auth.subject === subject
      && getGpSessionToken() === token;
    setLoading(true);
    setLoadError(null);
    setDocs([]);
    setReceipts([]);
    setSelected(new Set());
    try {
      const [listRes, logRes] = await Promise.all([
        fetch(`${getApiBase()}/api/cyberdoc/list`, authenticatedApiRequest(token, { signal: controller.signal })),
        fetch(`${getApiBase()}/api/cyberdoc/push-log`, authenticatedApiRequest(token, { signal: controller.signal })),
      ]);
      const [listBody, logBody] = await Promise.all([
        parseProtectedResponse(listRes, "CybDoc queue"),
        parseProtectedResponse(logRes, "CybDoc delivery history"),
      ]);
      if (!isCurrent()) return;
      if (!listBody || typeof listBody !== "object" || Array.isArray(listBody)
        || !Array.isArray((listBody as Record<string, unknown>).docs)) {
        throw new Error("CybDoc queue returned an invalid JSON shape; expected a docs array.");
      }
      if (!logBody || typeof logBody !== "object" || Array.isArray(logBody)
        || !Array.isArray((logBody as Record<string, unknown>).receipts)) {
        throw new Error("CybDoc delivery history returned an invalid JSON shape; expected a receipts array.");
      }
      setDocs((listBody as { docs: CybDocEntry[] }).docs);
      setReceipts((logBody as { receipts: PushReceipt[] }).receipts);
    } catch (error) {
      if (!isCurrent()) return;
      setDocs([]);
      setReceipts([]);
      setLoadError(error instanceof Error ? error.message : "CybDoc queue could not be loaded.");
    } finally {
      if (generation === loadGeneration.current) setLoading(false);
      if (loadController.current === controller) loadController.current = null;
    }
  }, [auth.status, auth.subject, auth.token]);

  useEffect(() => {
    void load();
    return () => {
      loadGeneration.current += 1;
      loadController.current?.abort();
      pushController.current?.abort();
    };
  }, [load]);

  function toggleAll() {
    if (allSelected) setSelected(new Set());
    else setSelected(new Set(pending.map(d => d.docId)));
  }

  function toggleDoc(docId: string) {
    setSelected(prev => {
      const next = new Set(prev);
      if (next.has(docId)) next.delete(docId); else next.add(docId);
      return next;
    });
  }

  async function push(docIds?: string[]) {
    const token = auth.status === "ready" && auth.token && getGpSessionToken() === auth.token ? auth.token : null;
    if (!token) {
      setPushStatus("error");
      setPushResult({ error: "CRM session is not ready; no document push was attempted." });
      return;
    }
    pushController.current?.abort();
    const controller = new AbortController();
    pushController.current = controller;
    setPushStatus("pushing"); setPushResult(null);
    try {
      const body = docIds ? { docIds } : {};
      const res = await fetch(`${getApiBase()}/api/cyberdoc/push-gpcyber`, {
        ...authenticatedApiRequest(token, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        signal: controller.signal,
        body: JSON.stringify(body),
        }),
      });
      const responseBody = await parseProtectedResponse(res, "CybDoc delivery");
      if (!responseBody || typeof responseBody !== "object" || Array.isArray(responseBody)) {
        throw new Error("CybDoc delivery returned an invalid JSON response.");
      }
      const data = responseBody as Record<string, unknown>;
      setPushResult(data);
      setPushStatus(data.ok === true ? "ok" : "error");
      if (data.ok !== true) {
        setPushResult({ ...data, error: data.error ?? data.message ?? "CybDoc delivery was not confirmed by the CRM API." });
        return;
      }
      // Refresh queue and history
      await load();
      setSelected(new Set());
      setShowHistory(true);
    } catch (err: unknown) {
      if (controller.signal.aborted) return;
      setPushResult({ error: err instanceof Error ? err.message : String(err) });
      setPushStatus("error");
    } finally {
      if (pushController.current === controller) pushController.current = null;
    }
  }

  function riskColor(score: number | null) {
    if (score === null) return "text-muted-foreground";
    if (score >= 70) return "text-red-400";
    if (score >= 45) return "text-amber-400";
    return "text-emerald-400";
  }

  return (
    <div className="space-y-4">
      {/* Queue panel */}
      <div className="border border-amber-400/30 bg-amber-400/5 p-5 space-y-4">
        <div className="flex items-start justify-between gap-4 flex-wrap">
          <div className="space-y-1">
            <div className="text-[10px] font-mono uppercase tracking-widest text-amber-400 flex items-center gap-2">
              <Inbox className="w-3 h-3" /> CybDoc Queue · Pending CM Documents
            </div>
            <p className="text-xs text-muted-foreground max-w-lg">
              Select documents to push, or send all pending at once. Each push seals documents via
              Nucleus codec and delivers them to the gpcybersecurity.com relay with a CRTA-style
              delivery receipt.{" "}
              <Link href="/doc-intelligence" className="text-primary hover:underline">
                Submit new documents via Doc Intelligence →
              </Link>
            </p>
          </div>
          <button onClick={() => void load()} disabled={loading || auth.status !== "ready" || !getGpSessionToken()}
            className="flex items-center gap-1.5 text-[10px] font-mono border border-border/40 px-2.5 py-1.5 hover:border-amber-400/40 hover:text-amber-300 transition-colors disabled:opacity-40 shrink-0">
            <RefreshCw className={`w-3 h-3 ${loading ? "animate-spin" : ""}`} /> Refresh
          </button>
        </div>

        {loading ? (
          <div className="flex items-center gap-2 text-xs text-muted-foreground py-4">
            <Loader2 className="w-4 h-4 animate-spin" /> Loading queue…
          </div>
        ) : loadError ? (
          <div data-testid="cyberdoc-load-error" className="border border-red-400/30 bg-red-400/5 p-4 space-y-2 text-xs font-mono text-red-300">
            <div className="flex items-center gap-2 font-bold"><AlertCircle className="w-3.5 h-3.5" /> Queue data unavailable</div>
            <div>{loadError}</div>
            <button onClick={() => void load()} disabled={auth.status !== "ready" || !getGpSessionToken()}
              className="border border-red-400/30 px-2.5 py-1 text-[10px] hover:bg-red-400/10 disabled:opacity-40">
              Retry queue
            </button>
          </div>
        ) : pending.length === 0 ? (
          <div className="border border-border/30 bg-card/20 p-4 text-center space-y-2">
            <CheckCircle2 className="w-5 h-5 text-emerald-400 mx-auto" />
            <div className="text-xs text-muted-foreground">
              The queue is empty; no pending documents are available.
            </div>
            <Link href="/doc-intelligence"
              className="inline-flex items-center gap-1.5 text-[10px] font-mono text-primary border border-primary/30 px-3 py-1.5 hover:bg-primary/5 transition-colors">
              <Brain className="w-3 h-3" /> Go to Doc Intelligence to submit
            </Link>
          </div>
        ) : (
          <>
            {/* Select-all row */}
            <div className="flex items-center justify-between gap-2 border-b border-border/30 pb-2">
              <button onClick={toggleAll} className="flex items-center gap-2 text-[10px] font-mono text-muted-foreground hover:text-foreground transition-colors">
                {allSelected
                  ? <SquareCheck className="w-3.5 h-3.5 text-amber-400" />
                  : <Square className="w-3.5 h-3.5" />}
                {allSelected ? "Deselect all" : `Select all (${pending.length})`}
              </button>
              <div className="text-[9px] font-mono text-muted-foreground/50">
                {selected.size > 0 ? `${selected.size} selected` : "none selected"}
              </div>
            </div>

            {/* Document list */}
            <div className="space-y-1">
              {pending.map(doc => (
                <div key={doc.docId}
                  className={`flex items-start gap-3 p-3 border transition-colors cursor-pointer ${selected.has(doc.docId) ? "border-amber-400/40 bg-amber-400/10" : "border-border/30 bg-card/10 hover:border-border/60"}`}
                  onClick={() => toggleDoc(doc.docId)}>
                  <div className="shrink-0 mt-0.5">
                    {selected.has(doc.docId)
                      ? <SquareCheck className="w-3.5 h-3.5 text-amber-400" />
                      : <Square className="w-3.5 h-3.5 text-muted-foreground/40" />}
                  </div>
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="text-xs font-medium truncate">{doc.docName}</span>
                      <span className="text-[9px] font-mono border border-border/40 px-1.5 py-0.5 text-muted-foreground shrink-0">{doc.docType}</span>
                    </div>
                    <div className="flex items-center gap-3 mt-0.5 flex-wrap">
                      <span className="text-[9px] font-mono text-muted-foreground/50">
                        {new Date(doc.submittedAt).toLocaleString("en-US", { month: "short", day: "numeric", hour: "2-digit", minute: "2-digit" })}
                      </span>
                      {doc.riskScore !== null && (
                        <span className={`text-[9px] font-mono ${riskColor(doc.riskScore)}`}>
                          Risk {doc.riskScore}
                        </span>
                      )}
                      {doc.aiFlag && (
                        <span className="text-[9px] font-mono text-violet-400 flex items-center gap-0.5">
                          <AlertTriangle className="w-2.5 h-2.5" /> AI-flag
                        </span>
                      )}
                    </div>
                    <div className="text-[9px] font-mono text-muted-foreground/30 mt-0.5 truncate">
                      chain: {doc.chainTag}
                    </div>
                  </div>
                </div>
              ))}
            </div>

            {/* Push buttons */}
            <div className="flex flex-col sm:flex-row gap-3 pt-1 sm:flex-wrap">
              <button
                onClick={() => push(selected.size > 0 ? Array.from(selected) : undefined)}
                disabled={auth.status !== "ready" || !getGpSessionToken() || pushStatus === "pushing" || loading || (selected.size === 0 && pending.length === 0)}
                className="flex items-center justify-center sm:justify-start gap-2 px-4 py-2 bg-amber-500 text-background text-xs font-bold font-mono uppercase hover:opacity-90 transition-opacity disabled:opacity-40 w-full sm:w-auto min-h-[44px]">
                {pushStatus === "pushing" ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Send className="w-3.5 h-3.5" />}
                {pushStatus === "pushing"
                  ? "Pushing…"
                  : selected.size > 0
                  ? `Push Selected (${selected.size})`
                  : `Push All (${pending.length})`}
              </button>
              {selected.size > 0 && (
                <button
                  onClick={() => push()}
                  disabled={auth.status !== "ready" || !getGpSessionToken() || pushStatus === "pushing" || loading}
                  className="flex items-center justify-center sm:justify-start gap-2 px-4 py-2 border border-amber-400/40 text-amber-300 text-xs font-mono uppercase hover:bg-amber-400/10 transition-colors disabled:opacity-40 w-full sm:w-auto min-h-[44px]">
                  <Send className="w-3.5 h-3.5" /> Push All ({pending.length})
                </button>
              )}
            </div>
          </>
        )}

        {/* Push result */}
        <AnimatePresence>
          {pushResult && (
            <motion.div
              initial={{ opacity: 0, y: 4 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }}
              className={`border p-4 space-y-2 text-xs font-mono ${pushStatus === "ok" ? "border-emerald-400/30 bg-emerald-400/5" : "border-red-400/30 bg-red-400/5"}`}>
              <div className={`flex items-center gap-2 font-bold ${pushStatus === "ok" ? "text-emerald-300" : "text-red-300"}`}>
                {pushStatus === "ok"
                  ? <><CheckCircle2 className="w-3.5 h-3.5" /> Delivered to gpcybersecurity.com</>
                  : <><AlertCircle className="w-3.5 h-3.5" /> Delivery error</>}
              </div>
              {pushStatus === "ok" && Boolean(pushResult.pushId) && (
                <div className="space-y-1 text-[10px] text-muted-foreground">
                  <div><span className="text-muted-foreground/50">Push ID</span> {String(pushResult.pushId)}</div>
                  {Boolean(pushResult.sealHmac) && <div><span className="text-muted-foreground/50">Seal HMAC</span> {String(pushResult.sealHmac).slice(0, 32)}…</div>}
                  <div><span className="text-muted-foreground/50">Documents</span> {String(pushResult.pushed)} sealed</div>
                </div>
              )}
              {pushStatus === "error" && (
                <div className="text-red-300/80">{String(pushResult.error ?? pushResult.message ?? "Unknown error")}</div>
              )}
            </motion.div>
          )}
        </AnimatePresence>
      </div>

      {/* Historical delivery receipts */}
      <div className="border border-border/40 bg-card/10">
        <button
          onClick={() => setShowHistory(o => !o)}
          disabled={auth.status !== "ready" || !getGpSessionToken()}
          className="w-full flex items-center justify-between gap-3 px-4 py-3 hover:bg-card/20 transition-colors">
          <div className="flex items-center gap-2 text-[10px] font-mono uppercase tracking-wider text-muted-foreground">
            <History className="w-3.5 h-3.5" /> Delivery History · {receipts.length} receipts
          </div>
          {showHistory ? <ChevronUp className="w-3.5 h-3.5 text-muted-foreground" /> : <ChevronDown className="w-3.5 h-3.5 text-muted-foreground" />}
        </button>

        <AnimatePresence>
          {showHistory && (
            <motion.div initial={{ height: 0, opacity: 0 }} animate={{ height: "auto", opacity: 1 }}
              exit={{ height: 0, opacity: 0 }} className="overflow-hidden">
              <div className="border-t border-border/30 divide-y divide-border/20">
                {receipts.length === 0 ? (
                  <div className="px-4 py-6 text-xs text-muted-foreground/50 text-center font-mono">
                    No delivery receipts yet
                  </div>
                ) : receipts.map((r) => (
                  <div key={r.pushId} className="px-4 py-3 space-y-1.5">
                    <div className="flex items-center gap-3 flex-wrap">
                      <div className={`flex items-center gap-1.5 text-[10px] font-mono font-bold ${r.status === "ok" ? "text-emerald-400" : "text-red-400"}`}>
                        {r.status === "ok"
                          ? <CheckCircle2 className="w-3 h-3" />
                          : <AlertCircle className="w-3 h-3" />}
                        {r.status === "ok" ? "DELIVERED" : "ERROR"}
                      </div>
                      <span className="text-[10px] font-mono text-muted-foreground">
                        {new Date(r.ts).toLocaleString("en-US", { month: "short", day: "numeric", year: "numeric", hour: "2-digit", minute: "2-digit", second: "2-digit" })}
                      </span>
                      <span className="text-[10px] font-mono text-amber-300/70">
                        {r.count} doc{r.count !== 1 ? "s" : ""} → {r.dest}
                      </span>
                      {r.relayId && (
                        <span className="text-[9px] font-mono text-muted-foreground/40">relay:{r.relayId.slice(0, 8)}…</span>
                      )}
                    </div>
                    <div className="flex items-start gap-2 text-[9px] font-mono text-muted-foreground/40">
                      <Hash className="w-2.5 h-2.5 shrink-0 mt-0.5" />
                      <span className="truncate">receipt:{r.receiptHash?.slice(0, 40) ?? r.sealHmac?.slice(0, 40)}…</span>
                    </div>
                    {r.docNames && r.docNames.length > 0 && (
                      <div className="flex flex-wrap gap-1">
                        {r.docNames.slice(0, 5).map((name, i) => (
                          <span key={i} className="text-[9px] font-mono border border-border/30 px-1.5 py-0.5 text-muted-foreground/60 truncate max-w-[160px]">
                            {name}
                          </span>
                        ))}
                        {r.docNames.length > 5 && (
                          <span className="text-[9px] font-mono text-muted-foreground/40">+{r.docNames.length - 5} more</span>
                        )}
                      </div>
                    )}
                  </div>
                ))}
              </div>
            </motion.div>
          )}
        </AnimatePresence>
      </div>
    </div>
  );
}

// ── Main Export ───────────────────────────────────────────────────────────────

export default function PlatformAlignment() {
  const auth = useGpAuthState();
  const clerkAuthEnabled = isClerkAuthEnabled();
  const [authClock, setAuthClock] = useState(Date.now());
  const [states, setStates] = useState<Record<string, EndpointState>>(
    Object.fromEntries(ENDPOINTS.map(ep => [ep.key, { status: "idle" as RelayStatus, data: null }]))
  );
  const [catalog, setCatalog] = useState<RelayServiceCatalog>({
    status: "loading",
    protocolMode: "legacy-hmac",
    services: {},
  });
  const [pollingAll, setPollingAll] = useState(false);
  const [lastSync, setLastSync] = useState<string | null>(null);
  const [cmGovernance, setCmGovernance] = useState<Record<string, unknown> | null>(null);
  const requestControllers = useRef<Record<string, AbortController>>({});
  const requestGeneration = useRef(0);
  const recoveredToken = useRef<string | null>(null);
  const previousAuthSubject = useRef<string | null>(null);

  const pollEndpoint = useCallback(async (ep: RelayEndpoint, protocol: "legacy-hmac" | "gp-readonly-v2") => {
    if (auth.status !== "ready") return;
    const token = getGpSessionToken();
    if (!token) return;
    requestControllers.current[ep.key]?.abort();
    const controller = new AbortController();
    requestControllers.current[ep.key] = controller;
    const requestVersion = requestGeneration.current;
    const subject = auth.subject;
    let timeout: ReturnType<typeof setTimeout> | undefined;
    let timedOut = false;
    const isCurrent = () => {
      if (controller.signal.aborted && !timedOut) return false;
      return requestVersion === requestGeneration.current
      && auth.status === "ready"
      && auth.subject === subject
      && getGpSessionToken() === token;
    };
    setStates(prev => ({ ...prev, [ep.key]: { ...prev[ep.key], status: "fetching" } }));
    if (ep.key === "governance") setCmGovernance(null);
    const t0 = Date.now();
    try {
      timeout = setTimeout(() => { timedOut = true; controller.abort(); }, 12_000);
      const res = await fetch(`${getApiBase()}${ep.path}`, {
        headers: { Accept: "application/json", Authorization: `Bearer ${token}` },
        credentials: "same-origin",
        signal: controller.signal,
      });
      clearTimeout(timeout);
      timeout = undefined;
      let data: unknown = undefined;
      let invalidJson = false;
      try {
        data = await res.json();
      } catch {
        invalidJson = true;
      }
      if (!isCurrent()) return;
      const latencyMs = Date.now() - t0;
      const lastChecked = nowIso();
      const expectsV2 = protocol === "gp-readonly-v2";
      if (invalidJson && res.status === 502) {
        setStates(prev => ({
          ...prev,
          [ep.key]: {
            status: "error",
            data: null,
            error: expectsV2
              ? "GP receiver response is not valid JSON for the gp-readonly-v2 contract."
              : "Legacy GP service returned a non-JSON HTTP 502 response.",
            errorOrigin: expectsV2 ? "receiver-incompatible" : "upstream",
            lastChecked,
          },
        }));
        return;
      }
      if (invalidJson && res.ok && expectsV2) {
        setStates(prev => ({
          ...prev,
          [ep.key]: {
            status: "error",
            data: null,
            error: "GP receiver response is not valid JSON for the gp-readonly-v2 contract.",
            errorOrigin: "receiver-incompatible",
            lastChecked,
          },
        }));
        return;
      }
      if (res.ok) {
        const validLegacyPayload = Boolean(data && typeof data === "object" && !Array.isArray(data));
        if (expectsV2 ? !isReadonlyV2Envelope(data, ep.key) : !validLegacyPayload) {
          setStates(prev => ({
            ...prev,
            [ep.key]: {
              status: "error",
              data: null,
              error: expectsV2
                ? "GP receiver response is missing or invalid for the gp-readonly-v2 read-only contract."
                : "Legacy GP response is not a JSON object.",
              errorOrigin: expectsV2 ? "receiver-incompatible" : "upstream",
              lastChecked,
            },
          }));
          return;
        }
        setStates(prev => ({ ...prev, [ep.key]: { status: "ok", data, latencyMs, lastChecked } }));
        if (ep.key === "governance") setCmGovernance(data as Record<string, unknown>);
      } else {
        const errBody = data && typeof data === "object" ? data as Record<string, unknown> : {};
        const origin = errBody.origin;
        const upstreamStatus = typeof errBody.upstreamStatus === "number" ? errBody.upstreamStatus : undefined;
        const hasTypedRelayError = (origin === "upstream" || origin === "configuration")
          && typeof errBody.error === "string"
          && typeof errBody.endpoint === "string"
          && errBody.readOnly === true;
        let errorOrigin: RelayErrorOrigin = "transport";
        let message = typeof errBody.error === "string" ? errBody.error
          : typeof errBody.detail === "string" ? errBody.detail : `HTTP ${res.status}`;
        if ((origin === "upstream" || origin === "configuration") && !hasTypedRelayError) {
          errorOrigin = "receiver-incompatible";
          message = "Relay error response is missing required gp-readonly-v2 fields.";
        } else if (origin === "upstream" && (
          upstreamStatus === 404
          || upstreamStatus === 501
          || (upstreamStatus === undefined && (res.status === 404 || res.status === 501))
        )) {
          errorOrigin = "service-unavailable";
          message = `GP does not currently expose this service (upstream HTTP ${upstreamStatus ?? res.status}). This is not a CRM credential failure.`;
        } else if (res.status === 502 && (
          origin === undefined
          || (origin === "upstream" && upstreamStatus === undefined)
          || /receiver|protocol|contract/i.test(message)
        )) {
          errorOrigin = "receiver-incompatible";
          message = "GP receiver is incompatible or has not deployed the gp-readonly-v2 protocol.";
        } else if (origin === "upstream") {
          errorOrigin = "upstream";
          message = `GP relay returned HTTP ${String(upstreamStatus ?? res.status)} — ${message}`;
        } else if (origin === "configuration") {
          errorOrigin = "configuration";
          message = `Relay configuration error — ${message}`;
        } else if (res.status === 401) {
          errorOrigin = "local-auth";
          message = "CRM session expired or is not authenticated. Sign in again, then retry.";
          if (auth.subject && recoveredToken.current !== token) {
            recoveredToken.current = token;
            retryClerkSession();
          }
        } else if (res.status === 403) {
          errorOrigin = "local-permission";
          message = "CRM account does not have permission to read this endpoint.";
        } else {
          message = `Relay API HTTP ${res.status} — ${message}`;
        }
        setStates(prev => ({
          ...prev,
          [ep.key]: {
            status: "error",
            data: null,
            error: message,
            errorOrigin,
            lastChecked,
          },
        }));
      }
    } catch (err: unknown) {
      if (!isCurrent()) return;
      setStates(prev => ({
        ...prev,
        [ep.key]: {
          status: "error",
          data: null,
          error: controller.signal.aborted ? "Relay request timed out." : err instanceof Error ? err.message : "Relay network error.",
          errorOrigin: "transport",
          lastChecked: nowIso(),
        },
      }));
    } finally {
      if (timeout) clearTimeout(timeout);
      if (requestControllers.current[ep.key] === controller) delete requestControllers.current[ep.key];
    }
  }, [auth.status, auth.subject, auth.token]);

  const pollAll = useCallback(async (catalogToUse: RelayServiceCatalog) => {
    if (auth.status !== "ready") return;
    const services = getPollableEndpoints(catalogToUse);
    if (services.length === 0) return;
    const pollVersion = requestGeneration.current;
    setPollingAll(true);
    setLastSync(nowIso());
    await Promise.all(services.map(ep => pollEndpoint(ep, endpointProtocol(ep, catalogToUse) ?? "legacy-hmac")));
    if (pollVersion === requestGeneration.current) setPollingAll(false);
  }, [auth.status, pollEndpoint]);

  const loadServiceCatalog = useCallback(async (): Promise<RelayServiceCatalog | null> => {
    if (auth.status !== "ready") return null;
    const token = getGpSessionToken();
    if (!token) return null;
    requestControllers.current.catalog?.abort();
    const controller = new AbortController();
    requestControllers.current.catalog = controller;
    const requestVersion = requestGeneration.current;
    const subject = auth.subject;
    const isCurrent = () => !controller.signal.aborted
      && requestVersion === requestGeneration.current
      && auth.status === "ready"
      && auth.subject === subject
      && getGpSessionToken() === token;
    setCatalog({ status: "loading", protocolMode: "legacy-hmac", services: {} });
    try {
      const response = await fetch(`${getApiBase()}/api/relay/gp/services`, {
        headers: { Accept: "application/json", Authorization: `Bearer ${token}` },
        credentials: "same-origin",
        signal: controller.signal,
      });
      let body: unknown;
      try {
        body = await response.json();
      } catch {
        body = null;
      }
      if (!isCurrent()) return null;
      if (response.status === 401 || response.status === 403) {
        const errorOrigin: RelayErrorOrigin = response.status === 401 ? "local-auth" : "local-permission";
        const error = response.status === 401
          ? "CRM session rejected while reading the GP service catalog."
          : "CRM account does not have permission to read the GP service catalog.";
        const failed: RelayServiceCatalog = {
          status: "error",
          protocolMode: "legacy-hmac",
          services: {},
          error,
          errorOrigin,
        };
        setCatalog(failed);
        if (response.status === 401 && auth.subject && recoveredToken.current !== token) {
          recoveredToken.current = token;
          retryClerkSession();
        }
        return failed;
      }
      if (response.ok) {
        const parsed = parseRelayServiceCatalog(body);
        if (parsed) {
          setCatalog(parsed);
          return parsed;
        }
      }
      const fallback = legacyFallbackCatalog(response.ok
        ? "The GP services catalog is invalid; using only the original legacy-HMAC reads."
        : `GP services catalog is unavailable (HTTP ${response.status}); using only the original legacy-HMAC reads.`);
      setCatalog(fallback);
      return fallback;
    } catch (error) {
      if (!isCurrent()) return null;
      const fallback = legacyFallbackCatalog(
        `GP services catalog could not be read (${error instanceof Error ? error.message : "transport error"}); using only the original legacy-HMAC reads.`,
      );
      setCatalog(fallback);
      return fallback;
    } finally {
      if (requestControllers.current.catalog === controller) delete requestControllers.current.catalog;
    }
  }, [auth.status, auth.subject, auth.token]);

  // Requests are held until a ready, subject-bound API JWT exists.
  useEffect(() => {
    const subjectChanged = previousAuthSubject.current !== auth.subject;
    requestGeneration.current += 1;
    const authRequestVersion = requestGeneration.current;
    Object.values(requestControllers.current).forEach(controller => controller.abort());
    requestControllers.current = {};
    if (auth.status === "ready") {
      previousAuthSubject.current = auth.subject;
      void (async () => {
        const loadedCatalog = await loadServiceCatalog();
        if (loadedCatalog && requestGeneration.current === authRequestVersion) {
          await pollAll(loadedCatalog);
        }
      })();
    } else {
      setPollingAll(false);
      setCatalog({ status: "loading", protocolMode: "legacy-hmac", services: {} });
      if (subjectChanged || auth.status === "signed-out" || auth.status === "error") {
        setStates(Object.fromEntries(ENDPOINTS.map(ep => [ep.key, { status: "idle" as RelayStatus, data: null }])));
        setLastSync(null);
        setCmGovernance(null);
      }
      previousAuthSubject.current = auth.subject;
    }
    return () => {
      requestGeneration.current += 1;
      Object.values(requestControllers.current).forEach(controller => controller.abort());
      requestControllers.current = {};
    };
  }, [auth.status, auth.subject, auth.token, loadServiceCatalog, pollAll]);

  const pollableEndpoints = getPollableEndpoints(catalog);
  const pollableIds = new Set(pollableEndpoints.map(ep => ep.key));
  const okCount = pollableEndpoints.filter(ep => states[ep.key]?.status === "ok").length;
  const errCount = pollableEndpoints.filter(ep => states[ep.key]?.status === "error").length;
  const overallOk = pollableEndpoints.length > 0 && okCount === pollableEndpoints.length;
  const checkedCount = okCount + errCount;
  const unavailableCount = pollableEndpoints.filter(ep => states[ep.key]?.errorOrigin === "service-unavailable").length;
  const incompatibleCount = pollableEndpoints.filter(ep => states[ep.key]?.errorOrigin === "receiver-incompatible").length;
  const otherErrorCount = errCount - unavailableCount - incompatibleCount;
  const localAuthErrors = pollableEndpoints.filter(ep => states[ep.key]?.errorOrigin === "local-auth").length
    + (catalog.errorOrigin === "local-auth" ? 1 : 0);
  const localPermissionErrors = pollableEndpoints.filter(ep => states[ep.key]?.errorOrigin === "local-permission").length
    + (catalog.errorOrigin === "local-permission" ? 1 : 0);
  const legacyPollableCount = pollableEndpoints.filter(ep => endpointProtocol(ep, catalog) === "legacy-hmac").length;
  const v2PollableCount = pollableEndpoints.filter(ep => endpointProtocol(ep, catalog) === "gp-readonly-v2").length;
  const expansionPendingCount = Array.from(EXPANSION_SERVICE_IDS).filter(id => !pollableIds.has(id)).length;
  const configRequiredCount = Array.from(LEGACY_SERVICE_IDS).filter(id =>
    catalog.status === "ready" && !pollableIds.has(id) && endpointCapabilityState(ENDPOINTS.find(ep => ep.key === id)!, catalog) === "configuration_required",
  ).length;
  const protocolLabel = legacyPollableCount > 0 && v2PollableCount > 0
    ? "CONFIGURED"
    : v2PollableCount > 0 ? "GP READ-ONLY V2" : "LEGACY HMAC";
  const protocolMixSuffix = legacyPollableCount > 0 && v2PollableCount > 0
    ? ` · ${legacyPollableCount} LEGACY HMAC + ${v2PollableCount} GP READ-ONLY V2`
    : "";
  const aggregateMessage = overallOk
    ? `${okCount}/${pollableEndpoints.length} ${protocolLabel} READS SUCCEEDED${protocolMixSuffix}`
    : checkedCount === pollableEndpoints.length && pollableEndpoints.length > 0
    ? `${okCount}/${pollableEndpoints.length} ${protocolLabel} READS SUCCEEDED${protocolMixSuffix}${unavailableCount ? ` · ${unavailableCount} SERVICE${unavailableCount === 1 ? "" : "S"} UNSUPPORTED` : ""}${incompatibleCount ? ` · ${incompatibleCount} RECEIVER INCOMPATIBLE` : ""}${otherErrorCount ? ` · ${otherErrorCount} OTHER READ ERROR${otherErrorCount === 1 ? "" : "S"}` : ""}`
    : "CHECKING RELAY…";
  const expansionSuffix = expansionPendingCount > 0 ? ` · ${expansionPendingCount} EXPANSION CHANNELS PENDING` : "";
  const configurationSuffix = configRequiredCount > 0 ? ` · ${configRequiredCount} LEGACY SERVICES REQUIRE CONFIGURATION` : "";
  const expansionStatusNote = expansionPendingCount === 0
    ? "The catalog marks all five expansion services as enabled for the active read-only protocol."
    : catalog.protocolMode === "gp-readonly-v2"
    ? `The catalog keeps ${expansionPendingCount} expansion service${expansionPendingCount === 1 ? "" : "s"} pending receiver deployment or configuration.`
    : "The five expansion services remain pending until the GP receiver is deployed and gp-readonly-v2 is explicitly enabled.";
  const retryBlocked = auth.retryAt != null && auth.retryAt > authClock;
  const privatePanelPrincipal = auth.status === "ready" && auth.subject && auth.token && getGpSessionToken() === auth.token
    ? auth.subject
    : null;

  useEffect(() => {
    if (!auth.retryAt) return;
    const timer = setInterval(() => setAuthClock(Date.now()), 1000);
    return () => clearInterval(timer);
  }, [auth.retryAt]);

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
          Read-only service metadata and alignment references between <span className="text-foreground font-medium">Guardian CRM</span> (kojie.works) and
          {" "}<span className="text-foreground font-medium">Guardian Posse Cybersecurity</span> (gpcybersecurity.com).
          The fixed GP service reads display receiver-supplied metadata only; they do not modify either platform.
        </p>
      </div>

      {/* Overall status bar */}
      <div className={`border p-4 flex items-center justify-between gap-4 ${auth.status === "error" || localAuthErrors > 0 || localPermissionErrors > 0 ? "border-red-400/30 bg-red-400/5" : overallOk ? "border-emerald-400/30 bg-emerald-400/5" : checkedCount > 0 ? "border-amber-400/30 bg-amber-400/5" : "border-border/40 bg-card/20"}`}>
        <div className="flex items-center gap-3">
          {auth.status === "ready" && overallOk ? <Wifi className="w-4 h-4 text-emerald-400" /> : auth.status === "error" || localAuthErrors > 0 || localPermissionErrors > 0 ? <WifiOff className="w-4 h-4 text-red-400" /> : <Radio className="w-4 h-4 text-amber-400 animate-pulse" />}
          <div>
            <div data-testid="status-relay-auth" className="text-xs font-bold font-mono">
              {localAuthErrors > 0 ? "CRM API SESSION REJECTED — SIGN-IN RECOVERY REQUIRED"
                : auth.status === "loading" ? "WAITING FOR CRM SESSION — RELAY POLLING PAUSED"
                : auth.status === "signed-out" ? "CRM SIGN-IN REQUIRED — RELAY POLLING PAUSED"
                : auth.status === "error" ? "CRM SESSION EXCHANGE FAILED — RETRY OR SIGN IN"
                : localPermissionErrors > 0 ? "CRM ADMIN PERMISSION REQUIRED"
                : catalog.status === "loading" ? "READING AUTHENTICATED GP SERVICE CATALOG…"
                : catalog.status === "error" ? "GP SERVICE CATALOG ACCESS FAILED"
                : pollableEndpoints.length === 0 ? "NO GP READ CHANNELS CONFIGURED"
                : `${aggregateMessage}${expansionSuffix}${configurationSuffix}`}
            </div>
            {auth.status !== "ready" && (
              <div data-testid="text-relay-auth-detail" className="text-[10px] font-mono text-muted-foreground/70 mt-0.5">
                {auth.status === "error" ? auth.error : auth.status === "loading" ? "Waiting for Clerk to finish loading the active account and its API session." : "Sign in to the CRM before reading the protected GP relay endpoints."}
              </div>
            )}
            {auth.status === "ready" && (
              <>
                <div data-testid="status-relay-protocol" className="text-[10px] font-mono text-muted-foreground/70 mt-0.5">
                  Expansion opt-in: {catalog.protocolMode === "gp-readonly-v2" ? "gp-readonly-v2 enabled" : "legacy-hmac default"}
                </div>
                {catalog.error && (
                  <div data-testid="text-relay-catalog-note" className="text-[10px] font-mono text-amber-300/80 mt-0.5">
                    {catalog.error}
                  </div>
                )}
              </>
            )}
            {lastSync && (
              <div className="text-[10px] font-mono text-muted-foreground/50 mt-0.5">
                Last poll started: {fmtTime(lastSync)} · authenticated CRM relay read
              </div>
            )}
          </div>
        </div>
        <div className="flex items-center gap-2 shrink-0">
          {auth.status !== "ready" && clerkAuthEnabled && (
            <SignInButton mode="modal">
              <button type="button" data-testid="button-relay-signin" className="text-xs font-mono border border-primary/40 px-3 py-1.5 text-primary hover:bg-primary/10 transition-colors">
                Sign in
              </button>
            </SignInButton>
          )}
          {auth.status !== "ready" && !clerkAuthEnabled && (
            <span data-testid="text-relay-platform-signin" className="text-xs font-mono text-muted-foreground/70">
              Use the platform sign-in, then retry this session.
            </span>
          )}
          {auth.status !== "ready" && (
            <button onClick={retryClerkSession} disabled={retryBlocked} data-testid="button-relay-auth-retry" className="text-xs font-mono border border-border/50 px-3 py-1.5 hover:border-primary/40 hover:text-primary transition-colors disabled:opacity-40">
              {retryBlocked ? `Retry in ${Math.ceil((auth.retryAt! - authClock) / 1000)}s` : "Retry session"}
            </button>
          )}
          <button onClick={() => void pollAll(catalog)} disabled={auth.status !== "ready" || catalog.status === "loading" || catalog.status === "error" || pollableEndpoints.length === 0 || pollingAll}
            data-testid="button-relay-sync-all"
            className="flex items-center gap-2 text-xs font-mono border border-border/50 px-3 py-1.5 hover:border-primary/40 hover:text-primary transition-colors disabled:opacity-40">
            <RefreshCw className={`w-3.5 h-3.5 ${pollingAll ? "animate-spin" : ""}`} /> Poll Enabled Services
          </button>
        </div>
      </div>

      <div data-testid="notice-gp-readonly-contract" className="border border-amber-400/30 bg-amber-400/5 p-4 space-y-2 text-xs text-muted-foreground">
        <div className="text-[10px] font-mono font-bold uppercase tracking-wider text-amber-300">
          GP read-only metadata contract · gp-readonly-v2
        </div>
        <p>
          These authenticated GETs only retrieve GP service metadata. The catalog reports legacy HMAC as the default; the original five services return their legacy JSON payloads. {expansionStatusNote}
          Global reads use the configured shared relay credential and are admin-only; the CRM relay API enforces that access.
        </p>
        <p>
          This contract does not run scans, install tools, dispatch jobs, contain threats, or certify security posture. Separate existing CRM workflows are not invoked by these reads.
        </p>
      </div>

      {/* Live relay endpoints */}
      <div className="space-y-4">
        <div className="text-[11px] font-mono uppercase tracking-wider text-muted-foreground flex items-center gap-2 border-b border-border/40 pb-2">
          <Radio className="w-3.5 h-3.5" /> Read-only GP Service Reads · 10 fixed services
        </div>
        <div className="space-y-2">
          {ENDPOINTS.map(ep => (
            <EndpointCard key={ep.key} ep={ep} state={states[ep.key]}
              onPoll={() => void pollEndpoint(ep, endpointProtocol(ep, catalog) ?? "legacy-hmac")}
              canPoll={auth.status === "ready" && (catalog.status === "ready" || catalog.status === "legacy-fallback") && pollableIds.has(ep.key)}
              capabilityState={endpointCapabilityState(ep, catalog)}
              protocol={endpointProtocol(ep, catalog)} />
          ))}
        </div>
      </div>

      {/* CM Governance sync panel */}
      <div className="space-y-4">
        <div className="text-[11px] font-mono uppercase tracking-wider text-muted-foreground flex items-center gap-2 border-b border-border/40 pb-2">
          <GitBranch className="w-3.5 h-3.5" /> CM Governance Read · /api/relay/gp/governance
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
                <span>
                  {states.governance.errorOrigin === "local-auth"
                    ? "The CRM API rejected this session before reaching the GP relay. Sign in again and retry the protected read."
                    : states.governance.errorOrigin === "local-permission"
                    ? "Your CRM account is signed in but does not have permission to read governance data."
                    : states.governance.errorOrigin === "upstream"
                    ? "The authenticated CRM relay proxy reached the GP service, which returned an upstream error."
                    : states.governance.errorOrigin === "service-unavailable"
                    ? "The GP receiver does not currently expose the governance service. This is not a CRM credential failure."
                    : states.governance.errorOrigin === "receiver-incompatible"
                    ? "The GP receiver response does not match gp-readonly-v2; a compatible receiver deployment is required."
                    : states.governance.errorOrigin === "configuration"
                    ? "The CRM relay is not configured to reach the GP governance service."
                    : "The governance read failed before a valid GP response was received."}
                </span>
              </div>
              <div className="border border-border/20 bg-card/10 p-4 space-y-2 text-xs text-muted-foreground">
                <div className="font-mono font-bold text-foreground/60 uppercase text-[10px]">Potential governance metadata, if returned; no automatic CRM changes:</div>
                {[
                  "CM baseline/ECO fields the GP receiver may expose as metadata",
                  "Compliance posture metadata the GP receiver may return; this read does not run an assessment",
                  "A GP proof-surface hash value, if present; this view does not certify or cross-validate it",
                  "A platform CM Plan version string, if supplied by the receiver",
                  "Relay health metadata, if included in the GP response",
                ].map((item, i) => (
                  <div key={i} className="flex items-start gap-2">
                    <ArrowRight className="w-3 h-3 text-primary/50 shrink-0 mt-0.5" /> {item}
                  </div>
                ))}
              </div>
            </div>
          ) : (
            <div className="flex items-center gap-2 text-xs text-muted-foreground">
              {auth.status === "ready"
                ? <><Loader2 className="w-4 h-4 animate-spin shrink-0" /> Polling governance endpoint…</>
                : <><Lock className="w-4 h-4 shrink-0" /> Waiting for CRM sign-in before polling governance…</>}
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

      {privatePanelPrincipal ? (
        <div key={privatePanelPrincipal}>
          {/* Contact compliance re-scan */}
          <div className="space-y-4">
            <div className="text-[11px] font-mono uppercase tracking-wider text-muted-foreground flex items-center gap-2 border-b border-border/40 pb-2">
              <Shield className="w-3.5 h-3.5" /> Contact Compliance Re-scan · CRM ↔ gpcybersecurity.com
            </div>
            <ContactRescanPanel principal={privatePanelPrincipal} />
          </div>

          {/* CybDoc Queue + Push */}
          <div className="space-y-4 mt-8">
            <div className="text-[11px] font-mono uppercase tracking-wider text-muted-foreground flex items-center gap-2 border-b border-border/40 pb-2">
              <Send className="w-3.5 h-3.5" /> CybDoc Queue · CRM → gpcybersecurity.com
              <Link href="/doc-intelligence" className="ml-auto flex items-center gap-1 text-[10px] font-mono text-primary border border-primary/30 px-2 py-0.5 hover:bg-primary/5 transition-colors">
                <Brain className="w-3 h-3" /> Doc Intelligence
              </Link>
            </div>
            <CybDocQueue />
          </div>
        </div>
      ) : (
        <div data-testid="private-panels-auth-pending" className="border border-border/40 bg-card/10 p-4 text-xs font-mono text-muted-foreground">
          Contact rescans and the CybDoc queue are paused until a verified CRM API session is ready.
        </div>
      )}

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
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3 pt-2 text-[10px] font-mono">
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
