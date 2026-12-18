/**
 * LSOA Desktop Agent — Hub Dashboard  (production-ready, customer-facing)
 * Guides a user from zero → connected in one click.
 * Auto-refreshes, plain-English status, no jargon on first glance.
 */

import { NativeBridgeResults } from "@/components/NativeBridgeResults";
import { useState, useEffect, useCallback, useRef } from "react";
import SiteMeta from "@/components/SiteMeta";
import { JacobHubIdentity } from "@/components/JacobHubIdentity";
import { JacobCharacter } from "@workspace/brand-tokens/JacobCharacter";
import ProvenanceLegend, { freshAt, observedAt } from "@/components/ProvenanceLegend";
import { getApiBase, apiHeaders } from "@/lib/api";
import { buildRepresentativeLsoaSnapshot, type RepresentativeLsoaSnapshot } from "@/lib/hub-representative-preview";
import {
  Monitor, Wifi, WifiOff, ShieldCheck, ShieldAlert, Activity,
  Download, Copy, Check, RefreshCw, AlertCircle, ChevronDown,
  ChevronUp, Circle, Zap, FileText, Lock, Cloud,
} from "lucide-react";

// ── Design tokens ──────────────────────────────────────────────────────────────
const BG       = "#07090c";
const CARD     = "#0d1117";
const CARDDEEP = "#080c10";
const BORDER   = "rgba(255,255,255,0.07)";
const FG       = "#eef2f6";
const MUTED    = "rgba(255,255,255,0.42)";
const MUTEDHI  = "rgba(255,255,255,0.78)";
const GREEN    = "#22c55e";
const GREENDIM = "rgba(34,197,94,0.10)";
const GREENBDR = "rgba(34,197,94,0.25)";
const TEAL     = "#00c8a0";
const TEALDIM  = "rgba(0,200,160,0.10)";
const TEALBDR  = "rgba(0,200,160,0.22)";
const RED      = "#f87171";
const REDDIM   = "rgba(248,113,113,0.10)";
const AMBER    = "#fbbf24";
const AMBERDIM = "rgba(251,191,36,0.10)";
const BLUE     = "#60a5fa";
const BLUEDIM  = "rgba(96,165,250,0.10)";
const BLUEBDR  = "rgba(96,165,250,0.25)";
const VIOLET   = "#a78bfa";

const SESSION_KEY = "lsoa_session_id";
const REFRESH_MS  = 20_000;

// ── Types ──────────────────────────────────────────────────────────────────────
interface ModelProvider { name: string; url: string; reachable: boolean }
interface AuditAction {
  action_id: string; chain_seq: number; action_type: string;
  instruction: string; status: string;
  cmmc_controls?: string[]; nist_controls?: string[];
  result_summary?: string; created_at: string; executed_at?: string;
}
interface AuditChain  { sessionId: string; total: number; actions: AuditAction[] }
interface VerifyResult { valid: boolean; totalRecords: number; brokenLinks: { seq: number; actionId: string; reason?: string }[] }
interface CmmcCoverage { sessionId: string; practicesCovered: number; totalEvidenceRecords: number; practices: { control: string; label: string; evidenceCount: number; actionIds: string[] }[] }
interface RelayStatus  { connected: boolean; endpoint?: string; sessionId?: string }
interface CompressionRuntime {
  ready: boolean;
  manifest: {
    codec: { id: string; version: string; fingerprint: string };
    codebook: { status: string; sha256: string | null; governanceOnly: boolean };
    rtosValidation: { status: string; mode: string; onTarget: boolean };
  } | null;
  eventIntegrity: { valid: boolean; count: number; head: string | null };
  error?: string;
}
interface CompressionRun {
  runId: string; actionId: string; stage: string; updatedAt: string;
  eventCount: number; verified: boolean;
}

// ── Helpers ────────────────────────────────────────────────────────────────────
function fmtTs(ts: string) {
  try {
    const d = new Date(ts);
    const now = new Date();
    const diff = (now.getTime() - d.getTime()) / 1000;
    if (diff < 60)    return `${Math.round(diff)}s ago`;
    if (diff < 3600)  return `${Math.round(diff / 60)}m ago`;
    return d.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
  } catch { return ts; }
}

const ACTION_ICONS: Record<string, React.ReactNode> = {
  chat:           <span>💬</span>,
  file_read:      <FileText size={13} />,
  file_write:     <FileText size={13} style={{ color: AMBER }} />,
  email:          <span>✉️</span>,
  script:         <span>⚙️</span>,
  zap:            <Zap size={13} />,
  mcp:            <span>🔌</span>,
  pi_scan:        <span>📡</span>,
  key_access:     <Lock size={13} />,
  m365_read:      <Cloud size={13} />,
  m365_write:     <Cloud size={13} style={{ color: AMBER }} />,
  network_scan:   <Wifi size={13} />,
  model_inference:<span>🤖</span>,
};
const ACTION_LABELS: Record<string, string> = {
  chat: "Chat", file_read: "Read file", file_write: "Write file",
  email: "Send email", script: "Run script", zap: "Zapier action",
  mcp: "MCP call", pi_scan: "Scan Pi node", key_access: "Key access",
  m365_read: "Read M365", m365_write: "Write M365",
  network_scan: "Network scan", model_inference: "AI inference", other: "Action",
};

function statusDot(status: string) {
  const map: Record<string, string> = { executed: GREEN, pending: AMBER, failed: RED, denied: RED };
  return map[status] ?? MUTED;
}

function CopyButton({ text }: { text: string }) {
  const [copied, setCopied] = useState(false);
  function copy() {
    navigator.clipboard.writeText(text).then(() => { setCopied(true); setTimeout(() => setCopied(false), 2000); });
  }
  return (
    <button onClick={copy} style={{ display: "flex", alignItems: "center", gap: 4, padding: "4px 10px", borderRadius: 6, border: `1px solid ${BORDER}`, background: "rgba(255,255,255,0.04)", color: copied ? GREEN : MUTED, fontSize: "0.72rem", cursor: "pointer" }}>
      {copied ? <Check size={11} /> : <Copy size={11} />}
      {copied ? "Copied" : "Copy"}
    </button>
  );
}

function Pill({ color, children }: { color: string; children: React.ReactNode }) {
  return (
    <span style={{ display: "inline-flex", alignItems: "center", gap: 4, padding: "2px 8px", borderRadius: 99, border: `1px solid ${color}40`, background: `${color}12`, color, fontSize: "0.68rem", fontFamily: "monospace", whiteSpace: "nowrap" }}>
      {children}
    </span>
  );
}

// ── Setup instructions ─────────────────────────────────────────────────────────
function SetupGuide({ sessionId, base, os = "macos" }: { sessionId: string; base: string; os?: string }) {
  const osName    = os === "windows" ? "Windows" : os === "linux" ? "Linux machine" : "Mac";
  const termLabel = os === "windows" ? "PowerShell" : os === "linux" ? "Terminal (Linux)" : "Terminal (macOS)";
  const openStep  = os === "windows" ? "Open PowerShell on your Windows machine"
                  : os === "linux"   ? "Open Terminal on your Linux machine"
                  : "Open Terminal on your Mac";
  const origin = typeof window !== "undefined" ? window.location.origin : "";
  const relayUrl = `${base.startsWith("http") ? base : `${origin}${base}`}/lsoa/relay/connect`;
  const relayCmd = `curl -sX POST ${relayUrl} \\
  -H 'Content-Type: application/json' \\
  -d '{"session_id":"${sessionId}"}'`;

  return (
    <div style={{ background: CARD, border: `1px solid ${TEALBDR}`, borderRadius: 14, padding: 28, display: "flex", flexDirection: "column", gap: 20 }}>
      <div>
        <div style={{ fontSize: "0.68rem", fontFamily: "monospace", color: TEAL, letterSpacing: "0.1em", marginBottom: 8 }}>NEXT STEP</div>
        <h3 style={{ fontWeight: 700, fontSize: "1.1rem", color: FG, marginBottom: 6 }}>Connect your agent to the hub</h3>
        <p style={{ color: MUTED, fontSize: "0.85rem", lineHeight: 1.6 }}>
          Your session is ready. Run this command on the {osName} where your Desktop Agent is installed to link it to this hub.
        </p>
      </div>

      <div style={{ background: CARDDEEP, borderRadius: 10, overflow: "hidden", border: `1px solid ${BORDER}` }}>
        <div style={{ padding: "8px 14px", borderBottom: `1px solid ${BORDER}`, display: "flex", alignItems: "center", justifyContent: "space-between" }}>
          <span style={{ fontSize: "0.72rem", color: MUTED, fontFamily: "monospace" }}>{termLabel} — run on your {osName}</span>
          <CopyButton text={relayCmd} />
        </div>
        <pre style={{ margin: 0, padding: "14px 16px", fontSize: "0.78rem", color: TEAL, fontFamily: "monospace", lineHeight: 1.7, overflowX: "auto", whiteSpace: "pre-wrap", wordBreak: "break-all" }}>
          {relayCmd}
        </pre>
      </div>

      <div style={{ display: "flex", gap: 10, flexWrap: "wrap" }}>
        {[
          { n: "1", label: openStep },
          { n: "2", label: "Paste and run the command above" },
          { n: "3", label: "Your agent appears live on this page" },
        ].map(s => (
          <div key={s.n} style={{ display: "flex", alignItems: "center", gap: 10, padding: "10px 14px", borderRadius: 8, border: `1px solid ${BORDER}`, background: CARDDEEP, flex: 1, minWidth: 180 }}>
            <div style={{ width: 24, height: 24, borderRadius: "50%", background: TEALDIM, border: `1px solid ${TEALBDR}`, display: "flex", alignItems: "center", justifyContent: "center", color: TEAL, fontSize: "0.72rem", fontWeight: 700, flexShrink: 0 }}>{s.n}</div>
            <span style={{ fontSize: "0.8rem", color: MUTEDHI }}>{s.label}</span>
          </div>
        ))}
      </div>

      <div style={{ fontSize: "0.75rem", color: MUTED, borderTop: `1px solid ${BORDER}`, paddingTop: 16 }}>
        <span style={{ color: MUTEDHI, fontWeight: 600 }}>Your session ID: </span>
        <code style={{ fontFamily: "monospace", color: TEAL }}>{sessionId}</code>
        {" "}<CopyButton text={sessionId} />
      </div>
    </div>
  );
}

// ── Status cards ───────────────────────────────────────────────────────────────
function StatusCard({ icon, title, value, sub, color, border: bdr }: {
  icon: React.ReactNode; title: string; value: string; sub?: string; color: string; border?: string;
}) {
  return (
    <div style={{ background: CARD, border: `1px solid ${bdr ?? BORDER}`, borderRadius: 12, padding: 20 }}>
      <div style={{ display: "flex", alignItems: "center", gap: 8, marginBottom: 14 }}>
        <div style={{ color, opacity: 0.8 }}>{icon}</div>
        <span style={{ fontSize: "0.68rem", fontFamily: "monospace", color: MUTED, letterSpacing: "0.08em", textTransform: "uppercase" }}>{title}</span>
      </div>
      <div style={{ fontSize: "1.1rem", fontWeight: 700, color }}>{value}</div>
      {sub && <div style={{ marginTop: 4, fontSize: "0.75rem", color: MUTED, lineHeight: 1.4 }}>{sub}</div>}
    </div>
  );
}

// ── Compliance bar ─────────────────────────────────────────────────────────────
function ComplianceBar({ label, covered, total, color }: { label: string; covered: number; total: number; color: string }) {
  const pct = total ? Math.round((covered / total) * 100) : 0;
  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 6 }}>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "baseline" }}>
        <span style={{ fontSize: "0.78rem", color: MUTEDHI }}>{label}</span>
        <span style={{ fontSize: "0.78rem", fontFamily: "monospace", color }}>{covered}/{total} <span style={{ color: MUTED }}>({pct}%)</span></span>
      </div>
      <div style={{ height: 6, background: BORDER, borderRadius: 99, overflow: "hidden" }}>
        <div style={{ height: "100%", width: `${pct}%`, background: color, borderRadius: 99, transition: "width 0.5s ease" }} />
      </div>
    </div>
  );
}

// ── Main page ──────────────────────────────────────────────────────────────────
function lsoaApiBase(rawBase: string): string {
  const trimmed = rawBase.replace(/\/+$/, "");
  return trimmed.endsWith("/api") ? trimmed : `${trimmed}/api`;
}

export default function LsoaDashboard() {
  const base = lsoaApiBase(getApiBase());

  const [sessionId,    setSessionId]    = useState<string>(() => localStorage.getItem(SESSION_KEY) ?? "");
  const [connecting,   setConnecting]   = useState(false);
  const [connectErr,   setConnectErr]   = useState("");
  const [showAdvanced, setShowAdvanced] = useState(false);
  const [advOs,        setAdvOs]        = useState("macos");
  const [advModel,     setAdvModel]     = useState("llama3");
  const [advProvider,  setAdvProvider]  = useState("ollama");

  const [providers,  setProviders]  = useState<ModelProvider[]>([]);
  const [auditChain, setAuditChain] = useState<AuditChain | null>(null);
  const [verify,     setVerify]     = useState<VerifyResult | null>(null);
  const [cmmc,       setCmmc]       = useState<CmmcCoverage | null>(null);
  const [relay,      setRelay]      = useState<RelayStatus | null>(null);
  const [compressionRuntime, setCompressionRuntime] = useState<CompressionRuntime | null>(null);
  const [compressionRuns, setCompressionRuns] = useState<CompressionRun[]>([]);
  const [loading,    setLoading]    = useState(false);
  const [countdown,  setCountdown]  = useState(REFRESH_MS / 1000);
  const [fetchError, setFetchError] = useState("");
  const [evidenceTime, setEvidenceTime] = useState<{ chain: string | null; verify: string | null; relay: string | null }>({ chain: null, verify: null, relay: null });
  const [evidenceError, setEvidenceError] = useState<{ chain: string | null; verify: string | null; relay: string | null }>({ chain: null, verify: null, relay: null });
  const [previewSnapshot, setPreviewSnapshot] = useState<RepresentativeLsoaSnapshot | null>(null);
  const [clock, setClock] = useState(() => Date.now());
  useEffect(() => {
    const timer = window.setInterval(() => setClock(Date.now()), 10_000);
    return () => window.clearInterval(timer);
  }, []);

  // Export helpers
  async function exportChain() {
    if (previewSnapshot) {
      const lines = previewSnapshot.auditChain.actions.map(a => JSON.stringify(a)).join("\n");
      const blob = new Blob([lines], { type: "application/x-ndjson" });
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a"); a.href = url; a.download = "lsoa-audit-representative-preview.jsonl"; a.click();
      URL.revokeObjectURL(url);
      return;
    }
    if (!sessionId) return;
    const r = await fetch(`${base}/lsoa/audit-chain/export`, { headers: { ...apiHeaders(), "x-lsoa-session-id": sessionId } });
    if (!r.ok) return;
    const blob = await r.blob();
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a"); a.href = url; a.download = `lsoa-audit-${sessionId.slice(0,8)}.jsonl`; a.click();
    URL.revokeObjectURL(url);
  }
  async function exportCompliance() {
    if (previewSnapshot) {
      const blob = new Blob([JSON.stringify({ representativePreview: true, ...previewSnapshot.cmmc }, null, 2)], { type: "application/json" });
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a"); a.href = url; a.download = "lsoa-compliance-representative-preview.json"; a.click();
      URL.revokeObjectURL(url);
      return;
    }
    if (!sessionId) return;
    const r = await fetch(`${base}/lsoa/compliance/export`, { headers: { ...apiHeaders(), "x-lsoa-session-id": sessionId } });
    if (!r.ok) return;
    const blob = await r.blob();
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a"); a.href = url; a.download = `lsoa-compliance-${sessionId.slice(0,8)}.json`; a.click();
    URL.revokeObjectURL(url);
  }

  const fetchData = useCallback(async (sid: string) => {
    if (!sid) return;
    setLoading(true);
    try {
      setFetchError("");
      const h = { ...apiHeaders(), "x-lsoa-session-id": sid };
      const [chainR, verifyR, cmmcR, relayR, modR, runtimeR, runsR] = await Promise.allSettled([
        fetch(`${base}/lsoa/audit-chain`,        { headers: h }),
        fetch(`${base}/lsoa/audit-chain/verify`, { headers: h }),
        fetch(`${base}/lsoa/compliance/cmmc`,    { headers: h }),
        fetch(`${base}/lsoa/relay/status`,       { headers: h }),
        fetch(`${base}/lsoa/models`,             { headers: apiHeaders() }),
        fetch(`${base}/lsoa/compression/status`, { headers: h }),
        fetch(`${base}/lsoa/compression/runs`,   { headers: h }),
      ]);
      async function read<T>(result: PromiseSettledResult<Response>): Promise<{ value: T | null; error: string | null }> {
        if (result.status === "rejected") return { value: null, error: "Network error" };
        if (!result.value.ok) return { value: null, error: `HTTP ${result.value.status}` };
        try { return { value: await result.value.json() as T, error: null }; }
        catch { return { value: null, error: "Invalid response" }; }
      }
      const [chainRead, verifyRead, relayRead] = await Promise.all([
        read<AuditChain>(chainR), read<VerifyResult>(verifyR),
        read<Partial<RelayStatus> & { relayConnected?: boolean }>(relayR),
      ]);
      const chainResult = chainRead.value && typeof chainRead.value.total === "number" && Array.isArray(chainRead.value.actions)
        ? chainRead : { value: null, error: chainRead.error ?? "Invalid chain response" };
      const verifyResult = verifyRead.value && typeof verifyRead.value.valid === "boolean" && typeof verifyRead.value.totalRecords === "number" && Array.isArray(verifyRead.value.brokenLinks)
        ? verifyRead : { value: null, error: verifyRead.error ?? "Invalid verification response" };
      const rawRelayConnected = typeof relayRead.value?.relayConnected === "boolean"
        ? relayRead.value.relayConnected
        : typeof relayRead.value?.connected === "boolean"
          ? relayRead.value.connected
          : null;
      const relayResult = relayRead.value && rawRelayConnected !== null
        ? { value: { ...relayRead.value, connected: rawRelayConnected } as RelayStatus, error: null }
        : { value: null, error: relayRead.error ?? "Invalid relay response" };
      const now = Date.now();
      const stamp = new Date(now).toISOString();
      setClock(now);
      setAuditChain(chainResult.value);
      setVerify(verifyResult.value);
      setRelay(relayResult.value);
      setEvidenceTime(previous => ({
        chain: chainResult.error ? previous.chain : stamp,
        verify: verifyResult.error ? previous.verify : stamp,
        relay: relayResult.error ? previous.relay : stamp,
      }));
      setEvidenceError({ chain: chainResult.error, verify: verifyResult.error, relay: relayResult.error });
      const [cmmcResult, modelsResult, runtimeResult, runsResult] = await Promise.all([
        read<CmmcCoverage>(cmmcR), read<{ providers: ModelProvider[] }>(modR),
        read<{ runtime: CompressionRuntime }>(runtimeR), read<{ runs: CompressionRun[] }>(runsR),
      ]);
      setCmmc(cmmcResult.value);
      setProviders(modelsResult.value?.providers ?? []);
      setCompressionRuntime(runtimeResult.value?.runtime ?? null);
      setCompressionRuns(runsResult.value?.runs ?? []);
    } catch {
      setFetchError("Could not reach the hub — check your connection and try again.");
      setAuditChain(null); setVerify(null); setRelay(null);
      setEvidenceError({ chain: "Request failed", verify: "Request failed", relay: "Request failed" });
    }
    setLoading(false);
    setCountdown(REFRESH_MS / 1000);
  }, [base]);

  // Auto-refresh
  const countRef = useRef<ReturnType<typeof setInterval> | null>(null);
  useEffect(() => {
    if (!sessionId) return;
    fetchData(sessionId);
    const refresh = setInterval(() => fetchData(sessionId), REFRESH_MS);
    const tick    = setInterval(() => setCountdown(c => Math.max(0, c - 1)), 1000);
    countRef.current = refresh;
    return () => { clearInterval(refresh); clearInterval(tick); };
  }, [sessionId, fetchData]);

  async function startSession() {
    setConnecting(true);
    setConnectErr("");
    const sid = crypto.randomUUID();
    try {
      const r = await fetch(`${base}/lsoa/session`, {
        method: "POST",
        credentials: "include",
        headers: apiHeaders(),
        body: JSON.stringify({ sessionId: sid, modelProvider: advProvider, modelName: advModel, os: advOs }),
      });
      const d = await r.json().catch(() => null);
      if (r.ok && d?.ok) {
        localStorage.setItem(SESSION_KEY, sid);
        setSessionId(sid);
      } else {
        setConnectErr(d?.error ?? `Could not start a session (HTTP ${r.status}). Make sure the API server is running.`);
      }
    } catch {
      setConnectErr("Could not reach the hub. Check your connection and try again.");
    }
    setConnecting(false);
  }

  function disconnect() {
    localStorage.removeItem(SESSION_KEY);
    setSessionId(""); setAuditChain(null); setVerify(null); setCmmc(null); setRelay(null);
    setCompressionRuntime(null); setCompressionRuns([]);
    setEvidenceTime({ chain: null, verify: null, relay: null });
    setEvidenceError({ chain: null, verify: null, relay: null });
  }

  const activePreview = previewSnapshot !== null;
  const viewSessionId = activePreview ? previewSnapshot.sessionId : sessionId;
  const viewAuditChain = activePreview ? previewSnapshot.auditChain : auditChain;
  const viewVerify = activePreview ? previewSnapshot.verify : verify;
  const viewCmmc = activePreview ? previewSnapshot.cmmc : cmmc;
  const viewRelay = activePreview ? previewSnapshot.relay : relay;
  const viewProviders = activePreview ? previewSnapshot.models : providers;
  const viewCompressionRuntime = activePreview ? previewSnapshot.compressionRuntime : compressionRuntime;
  const viewCompressionRuns = activePreview ? previewSnapshot.compressionRuns : compressionRuns;

  const chainCurrent = activePreview || (freshAt(evidenceTime.chain, clock) && !evidenceError.chain);
  const verifyCurrent = activePreview || (freshAt(evidenceTime.verify, clock) && !evidenceError.verify);
  const relayCurrent = activePreview || (freshAt(evidenceTime.relay, clock) && !evidenceError.relay);
  const hasActions   = chainCurrent && (viewAuditChain?.total ?? 0) > 0;
  const chainOk      = verifyCurrent ? viewVerify?.valid ?? null : null;
  const liveModel    = viewProviders.find(p => p.reachable);

  return (
    <div style={{ background: BG, minHeight: "100vh", color: FG, fontFamily: "system-ui, -apple-system, sans-serif" }}>
      <div className="mx-auto max-w-5xl px-6 pt-4"><NativeBridgeResults /></div>
      <div className="mx-auto max-w-5xl px-6 pt-3" data-testid="lsoa-ingress-handoff">
        <div style={{ background: CARD, border: `1px solid ${BORDER}`, borderRadius: 10, padding: "12px 16px", fontSize: "0.75rem", color: MUTED, lineHeight: 1.6 }}>
          <span style={{ color: MUTEDHI, fontWeight: 600 }}>Inside agent to outside Hub handoff (read-only links). </span>
          Governed data ingress runs in the native desktop app against a local Hub. This page never sends source bytes and does not read native sessions. Review views:{" "}
          <a href="/hub-governance" style={{ color: TEAL }}>Governance</a> · <a href="/pcm4-stack" style={{ color: TEAL }}>PCM</a> · <a href="/verigate-admission" style={{ color: TEAL }}>VeriGate</a> · <a href="/gp-rtos-ai" style={{ color: TEAL }}>GP_RTOS</a>
        </div>
      </div>
      <style>{`
        @keyframes pulse { 0%,100%{opacity:1} 50%{opacity:0.4} }
        @keyframes spin { to{transform:rotate(360deg)} }
        *{box-sizing:border-box} button:disabled{opacity:0.4;cursor:not-allowed}
        input,select{outline:none}
      `}</style>

      <SiteMeta
        title="Jacob Desktop Agent Monitor — Guardian Posse Hub"
        description="Live view of your Local Sovereign Operator Agent — actions, security posture, and compliance coverage."
      />

      {/* ── Top bar ──────────────────────────────────────────────────────────── */}
      <div style={{ borderBottom: `1px solid ${BORDER}`, padding: "14px 28px", display: "flex", alignItems: "center", justifyContent: "space-between", gap: 12 }}>
        <div style={{ display: "flex", alignItems: "center", gap: 12 }}>
          <div style={{ width: 40, height: 52, display: "flex", alignItems: "center", justifyContent: "center", flexShrink: 0 }}>
            <JacobCharacter pose="wave" size={26} animate={false} shadow={false} alt="" data-testid="img-dashboard-jacob-header" />
          </div>
          <div>
            <div style={{ fontWeight: 700, fontSize: "0.95rem" }}>Jacob · Desktop Agent Monitor</div>
            <div style={{ fontSize: "0.68rem", color: MUTED }}>Guardian Posse Hub · Local Sovereign Operator</div>
          </div>
        </div>

        <div style={{ display: "flex", alignItems: "center", gap: 10, flexWrap: "wrap" }}>
          <button
            type="button"
            data-testid="lsoa-preview-toggle"
            onClick={() => setPreviewSnapshot(prev => (prev ? null : buildRepresentativeLsoaSnapshot()))}
            style={{ padding: "5px 12px", borderRadius: 7, border: `1px solid ${TEALBDR}`, background: activePreview ? TEALDIM : "rgba(255,255,255,0.04)", color: TEAL, fontSize: "0.75rem", cursor: "pointer", fontWeight: 600 }}
          >
            {activePreview ? "Exit Representative Data" : "Load Representative Data"}
          </button>
          {viewSessionId && (
            <>
              {activePreview
                ? <Pill color={BLUE}>REPRESENTATIVE PREVIEW</Pill>
                : relayCurrent && viewRelay?.connected
                  ? <Pill color={GREEN}><Circle size={7} style={{ fill: GREEN }} /> Live</Pill>
                  : <Pill color={AMBER}><Circle size={7} style={{ fill: AMBER }} /> {relayCurrent ? "Not connected" : "Relay unknown"}</Pill>
              }
              {!activePreview && (
                <>
                  <button
                    onClick={() => fetchData(sessionId)}
                    style={{ display: "flex", alignItems: "center", gap: 6, padding: "5px 12px", borderRadius: 7, border: `1px solid ${BORDER}`, background: "rgba(255,255,255,0.04)", color: MUTED, fontSize: "0.75rem", cursor: "pointer" }}
                  >
                    <RefreshCw size={12} style={loading ? { animation: "spin 0.8s linear infinite" } : undefined} />
                    Refresh {!loading && countdown > 0 && <span style={{ color: "rgba(255,255,255,0.25)" }}>in {countdown}s</span>}
                  </button>
                  <button onClick={disconnect} style={{ fontSize: "0.72rem", color: MUTED, background: "none", border: "none", cursor: "pointer" }}>
                    Disconnect
                  </button>
                </>
              )}
            </>
          )}
        </div>
      </div>

      <div style={{ maxWidth: 1160, margin: "0 auto", padding: "32px 24px", display: "flex", flexDirection: "column", gap: 28 }}>
        <JacobHubIdentity
          current="monitor"
          titleAs="h1"
          eyebrow="Jacob · Desktop Agent Monitor"
          title="Desktop Agent Monitor"
          lede="Guardian Posse Hub · Local Sovereign Operator. Review agent actions, audit-chain verification and compliance evidence reported by the Hub."
          data-testid="jacob-monitor-identity"
        />

        {activePreview && (
          <div
            data-testid="lsoa-preview-banner"
            style={{ background: BLUEDIM, border: `1px solid ${BLUEBDR}`, borderRadius: 10, padding: "12px 16px", fontSize: "0.78rem", color: "#dbeafe", display: "flex", alignItems: "center", justifyContent: "space-between", gap: 12, flexWrap: "wrap" }}
          >
            <span>
              <strong>REPRESENTATIVE PREVIEW — NOT LIVE AGENT.</strong> Showing schema-identical sample actions, CMMC/NIST mappings, and NC2 compression runs for cloud inspection. Live desktop agent sessions on your Hub are unaffected.
            </span>
          </div>
        )}

        {/* ── No session → welcome ─────────────────────────────────────────── */}
        {!viewSessionId && (
          <div id="lsoa-monitor-workspace" style={{ maxWidth: 580, margin: "40px auto 0", display: "flex", flexDirection: "column", gap: 20 }}>
            {/* Hero */}
            <div style={{ textAlign: "center", marginBottom: 8 }}>
              <div style={{ display: "flex", justifyContent: "center", margin: "0 auto 16px" }}>
                <JacobCharacter pose="wave" size={110} data-testid="img-dashboard-jacob" />
              </div>
              <p style={{ color: TEAL, fontSize: "0.75rem", fontFamily: "monospace", letterSpacing: "0.08em", marginBottom: 8 }}>JACOB · DESKTOP AGENT</p>
              <h2 style={{ fontSize: "1.6rem", fontWeight: 800, marginBottom: 10 }}>Connect Your Desktop Agent</h2>
              <p style={{ color: MUTED, fontSize: "0.9rem", lineHeight: 1.7, maxWidth: 440, margin: "0 auto" }}>
                Once connected, you'll see every action your agent takes — in real time, with a full tamper-proof audit trail.
              </p>
            </div>

            {/* Connect card */}
            <div style={{ background: CARD, border: `1px solid ${BORDER}`, borderRadius: 14, padding: 28, display: "flex", flexDirection: "column", gap: 16 }}>
              <button
                onClick={startSession}
                disabled={connecting}
                style={{ padding: "13px 20px", borderRadius: 10, border: "none", background: TEAL, color: "#000", fontWeight: 700, fontSize: "1rem", cursor: "pointer", display: "flex", alignItems: "center", justifyContent: "center", gap: 8 }}
              >
                {connecting
                  ? <><div style={{ width: 16, height: 16, border: "2px solid rgba(0,0,0,0.3)", borderTop: "2px solid #000", borderRadius: "50%", animation: "spin 0.8s linear infinite" }} /> Starting…</>
                  : <><Activity size={18} /> Start Monitoring</>
                }
              </button>

              {connectErr && (
                <div style={{ background: REDDIM, border: "1px solid rgba(248,113,113,0.22)", borderRadius: 8, padding: "10px 14px", fontSize: "0.82rem", color: RED, display: "flex", gap: 8 }}>
                  <AlertCircle size={14} style={{ flexShrink: 0, marginTop: 1 }} />
                  {connectErr}
                </div>
              )}

              {/* Advanced */}
              <button
                onClick={() => setShowAdvanced(v => !v)}
                style={{ display: "flex", alignItems: "center", gap: 6, background: "none", border: "none", color: MUTED, fontSize: "0.78rem", cursor: "pointer", padding: 0 }}
              >
                {showAdvanced ? <ChevronUp size={13} /> : <ChevronDown size={13} />}
                Advanced settings
              </button>

              {showAdvanced && (
                <div style={{ display: "flex", flexDirection: "column", gap: 12, paddingTop: 4 }}>
                  <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 10 }}>
                    <div>
                      <label style={{ fontSize: "0.72rem", color: MUTED, display: "block", marginBottom: 5 }}>Operating system</label>
                      <select value={advOs} onChange={e => setAdvOs(e.target.value)} style={{ width: "100%", background: CARDDEEP, border: `1px solid ${BORDER}`, borderRadius: 7, padding: "8px 10px", color: FG, fontSize: "0.82rem" }}>
                        <option value="macos">macOS</option>
                        <option value="windows">Windows</option>
                        <option value="linux">Linux</option>
                      </select>
                    </div>
                    <div>
                      <label style={{ fontSize: "0.72rem", color: MUTED, display: "block", marginBottom: 5 }}>AI provider</label>
                      <select value={advProvider} onChange={e => setAdvProvider(e.target.value)} style={{ width: "100%", background: CARDDEEP, border: `1px solid ${BORDER}`, borderRadius: 7, padding: "8px 10px", color: FG, fontSize: "0.82rem" }}>
                        <option value="ollama">Ollama</option>
                        <option value="lmstudio">LM Studio</option>
                        <option value="gpt4all">GPT4All</option>
                        <option value="openai">OpenAI (cloud)</option>
                      </select>
                    </div>
                  </div>
                  <div>
                    <label style={{ fontSize: "0.72rem", color: MUTED, display: "block", marginBottom: 5 }}>Model name</label>
                    <input value={advModel} onChange={e => setAdvModel(e.target.value)} placeholder="llama3" style={{ width: "100%", background: CARDDEEP, border: `1px solid ${BORDER}`, borderRadius: 7, padding: "8px 10px", color: FG, fontSize: "0.82rem" }} />
                  </div>
                </div>
              )}
            </div>

            {/* What you'll see */}
            <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr 1fr", gap: 10 }}>
              {[
                { icon: <Activity size={16} style={{ color: TEAL }} />, label: "Live action feed", desc: "Every task your agent runs, logged in order" },
                { icon: <ShieldCheck size={16} style={{ color: GREEN }} />, label: "Tamper-proof chain", desc: "Every record cryptographically linked" },
                { icon: <FileText size={16} style={{ color: BLUE }} />, label: "Compliance evidence", desc: "CMMC & NIST controls auto-mapped" },
              ].map(f => (
                <div key={f.label} style={{ background: CARD, border: `1px solid ${BORDER}`, borderRadius: 10, padding: 14 }}>
                  <div style={{ marginBottom: 8 }}>{f.icon}</div>
                  <div style={{ fontWeight: 600, fontSize: "0.8rem", marginBottom: 4 }}>{f.label}</div>
                  <div style={{ fontSize: "0.72rem", color: MUTED, lineHeight: 1.5 }}>{f.desc}</div>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* ── Session active ───────────────────────────────────────────────── */}
        {viewSessionId && (
          <div id="lsoa-monitor-workspace" style={{ display: "flex", flexDirection: "column", gap: 28 }}>
            {/* Setup guide — shown until relay connects */}
             {!activePreview && relayCurrent && !viewRelay?.connected && (
              <SetupGuide sessionId={viewSessionId} base={base} os={advOs} />
            )}

            {/* Fetch error */}
            {!activePreview && fetchError && (
              <div style={{ background: AMBERDIM, border: "1px solid rgba(251,191,36,0.3)", borderRadius: 10, padding: "10px 16px", fontSize: "0.82rem", color: AMBER, display: "flex", gap: 8, alignItems: "center" }}>
                <AlertCircle size={14} style={{ flexShrink: 0 }} />
                {fetchError}
              </div>
            )}

            {/* Status row */}
             <section style={{ background: CARDDEEP, border: `1px solid ${TEALBDR}`, borderRadius: 12, padding: "16px 20px", fontSize: "0.76rem", color: MUTEDHI, lineHeight: 1.6 }} data-testid="status-lsoa-provenance">
               <div style={{ color: TEAL, fontFamily: "monospace", letterSpacing: "0.1em", fontSize: "0.68rem", marginBottom: 6 }}>
                 {activePreview ? "REPRESENTATIVE PREVIEW PROVENANCE · NOT LIVE AGENT" : "OBSERVED PROVENANCE · THIS SESSION"}
               </div>
               <div>Hub relay: {relayCurrent ? (viewRelay?.connected ? "connected" : "not connected") : "unknown"} · Source: {activePreview ? "representative preview fixture" : `/lsoa/relay/status · last successful read ${observedAt(evidenceTime.relay)}${evidenceError.relay ? ` · ${evidenceError.relay}` : ""}`}</div>
               <div>Audit chain: {chainCurrent ? `${viewAuditChain?.total ?? 0} recorded actions` : "unknown"} · Source: {activePreview ? "representative preview fixture" : `/lsoa/audit-chain · last successful read ${observedAt(evidenceTime.chain)}${evidenceError.chain ? ` · ${evidenceError.chain}` : ""}`}</div>
               <div>Chain integrity: {chainOk === null ? "unknown" : chainOk ? "valid for records checked" : "broken links reported"} · Source: {activePreview ? "representative preview fixture" : `/lsoa/audit-chain/verify · last successful read ${observedAt(evidenceTime.verify)}${evidenceError.verify ? ` · ${evidenceError.verify}` : ""}`}</div>
               <div style={{ color: MUTED, marginTop: 5 }}>A connected relay or valid chain does not prove device signature or physical execution. Both are unknown here.</div>
               <ProvenanceLegend />
             </section>
            <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit,minmax(210px,1fr))", gap: 14 }}>
              <StatusCard
                icon={chainOk === null ? <ShieldAlert size={18} /> : chainOk ? <ShieldCheck size={18} /> : <ShieldAlert size={18} />}
                title="Security chain"
                 value={chainOk === null ? "Unknown" : chainOk ? "Chain valid" : "Issue detected"}
                 sub={verifyCurrent && viewVerify ? `${viewVerify.totalRecords} records checked${viewVerify.brokenLinks.length > 0 ? ` · ${viewVerify.brokenLinks.length} broken` : ""}` : "Verification unavailable or stale"}
                color={chainOk === null ? MUTED : chainOk ? GREEN : RED}
                border={chainOk ? GREENBDR : chainOk === false ? "rgba(248,113,113,0.3)" : undefined}
              />
              <StatusCard
                 icon={relayCurrent && viewRelay?.connected ? <Wifi size={18} /> : <WifiOff size={18} />}
                title="Hub relay"
                 value={!relayCurrent ? "Unknown" : viewRelay?.connected ? "Connected" : "Not connected"}
                 sub={!relayCurrent ? "Relay status unavailable or stale" : viewRelay?.connected ? "Hub reports relay connected; delivery not independently proven" : "Run the connect command to link your agent"}
                 color={relayCurrent && viewRelay?.connected ? GREEN : AMBER}
                 border={relayCurrent && viewRelay?.connected ? GREENBDR : undefined}
              />
              <StatusCard
                icon={<Monitor size={18} />}
                title="Local AI models"
                value={liveModel ? liveModel.name : viewProviders.length ? "None reachable" : "Scanning…"}
                sub={liveModel ? "Ready for inference" : viewProviders.length ? `Start Ollama or LM Studio on your ${advOs === "windows" ? "Windows machine" : advOs === "linux" ? "Linux machine" : "Mac"}` : undefined}
                color={liveModel ? GREEN : AMBER}
              />
              <StatusCard
                icon={viewCompressionRuntime?.ready ? <ShieldCheck size={18} /> : <ShieldAlert size={18} />}
                title="Governed NC2 runtime"
                value={viewCompressionRuntime === null ? "Local-only check" : viewCompressionRuntime.ready ? "Ready · lossless" : "Needs repair"}
                sub={viewCompressionRuntime?.ready
                  ? `${viewCompressionRuntime.eventIntegrity.count} hash-linked events · ${viewCompressionRuntime.manifest?.rtosValidation.status === "recorded-simulator-port" ? "simulator record only" : "RTOS validation unavailable"}`
                  : "Available only from a local loopback Hub; no cloud fallback."}
                color={viewCompressionRuntime?.ready ? GREEN : viewCompressionRuntime === null ? MUTED : AMBER}
                border={viewCompressionRuntime?.ready ? GREENBDR : undefined}
              />
            </div>

            {/* Governed codec runtime */}
            <div style={{ background: CARD, border: `1px solid ${viewCompressionRuntime?.ready ? GREENBDR : BORDER}`, borderRadius: 14, overflow: "hidden" }}>
              <div style={{ padding: "18px 22px", borderBottom: `1px solid ${BORDER}`, display: "flex", alignItems: "center", justifyContent: "space-between", gap: 12, flexWrap: "wrap" }}>
                <div>
                  <div style={{ fontSize: "0.68rem", fontFamily: "monospace", color: TEAL, letterSpacing: "0.08em", marginBottom: 4 }}>GOVERNED OFFLINE CODEC</div>
                  <div style={{ fontWeight: 700, fontSize: "1rem" }}>Nucleus Embedded NC2-LZ77</div>
                </div>
                <Pill color={viewCompressionRuntime?.ready ? GREEN : AMBER}>
                  {activePreview ? "REPRESENTATIVE RUNTIME" : viewCompressionRuntime?.ready ? "LOCAL RUNTIME READY" : "LOOPBACK HUB REQUIRED"}
                </Pill>
              </div>
              <div style={{ padding: "16px 22px", display: "grid", gridTemplateColumns: "repeat(auto-fit,minmax(190px,1fr))", gap: 16 }}>
                <div>
                  <div style={{ fontSize: "0.68rem", color: MUTED, fontFamily: "monospace", marginBottom: 5 }}>MANIFEST & CODEBOOK</div>
                  <div style={{ fontSize: "0.82rem", color: MUTEDHI }}>
                    {viewCompressionRuntime?.manifest?.codebook.status ?? "Not visible from this Hub"}
                  </div>
                  <div style={{ fontSize: "0.72rem", color: MUTED, marginTop: 4 }}>
                    {viewCompressionRuntime?.manifest?.codebook.governanceOnly ? "Fingerprint tracked; not applied to lossless NC2." : "No codebook claim."}
                  </div>
                </div>
                <div>
                  <div style={{ fontSize: "0.68rem", color: MUTED, fontFamily: "monospace", marginBottom: 5 }}>RTOS PROVENANCE</div>
                  <div style={{ fontSize: "0.82rem", color: MUTEDHI }}>
                    {viewCompressionRuntime?.manifest?.rtosValidation.status ?? "Unavailable"}
                  </div>
                  <div style={{ fontSize: "0.72rem", color: MUTED, marginTop: 4 }}>
                    {viewCompressionRuntime?.manifest?.rtosValidation.onTarget ? "On-target record supplied" : "Simulator-port evidence is not on-target execution."}
                  </div>
                </div>
                <div>
                  <div style={{ fontSize: "0.68rem", color: MUTED, fontFamily: "monospace", marginBottom: 5 }}>EVENT CHAIN</div>
                  <div style={{ fontSize: "0.82rem", color: viewCompressionRuntime?.eventIntegrity.valid ? GREEN : AMBER }}>
                    {viewCompressionRuntime?.eventIntegrity.valid ? "Integrity verified" : "Awaiting local verification"}
                  </div>
                  <div style={{ fontSize: "0.72rem", color: MUTED, marginTop: 4 }}>
                    {viewCompressionRuns[0] ? `Latest: ${viewCompressionRuns[0].stage.replaceAll("_", " ")} · ${fmtTs(viewCompressionRuns[0].updatedAt)}` : "No governed run recorded yet"}
                  </div>
                </div>
              </div>
              {viewCompressionRuns.length > 0 && (
                <div style={{ borderTop: `1px solid ${BORDER}`, padding: "12px 22px", display: "flex", gap: 12, overflowX: "auto" }}>
                  {viewCompressionRuns.slice(0, 3).map(run => (
                    <div key={run.runId} style={{ minWidth: 220, background: CARDDEEP, border: `1px solid ${BORDER}`, borderRadius: 8, padding: "9px 11px" }}>
                      <div style={{ fontSize: "0.72rem", color: run.verified ? GREEN : AMBER, fontFamily: "monospace" }}>
                        {run.verified ? "✓ VERIFIED" : "○ IN PROGRESS"} · {run.stage.replaceAll("_", " ").toUpperCase()}
                      </div>
                      <div style={{ fontSize: "0.68rem", color: MUTED, marginTop: 4 }}>{run.eventCount} events · {fmtTs(run.updatedAt)}</div>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* Audit trail */}
            <div style={{ background: CARD, border: `1px solid ${BORDER}`, borderRadius: 14, overflow: "hidden" }}>
              <div style={{ padding: "18px 22px", borderBottom: `1px solid ${BORDER}`, display: "flex", alignItems: "center", justifyContent: "space-between", flexWrap: "wrap", gap: 10 }}>
                <div>
                  <div style={{ fontSize: "0.68rem", fontFamily: "monospace", color: MUTED, letterSpacing: "0.08em", marginBottom: 4 }}>AUDIT TRAIL</div>
                  <div style={{ fontWeight: 700, fontSize: "1rem" }}>
                    {chainCurrent && viewAuditChain ? (hasActions ? `${viewAuditChain.total} action${viewAuditChain.total !== 1 ? "s" : ""} recorded` : "No actions yet") : "Chain status unknown"}
                  </div>
                </div>
                {hasActions && (
                  <button onClick={exportChain} style={{ display: "flex", alignItems: "center", gap: 6, padding: "7px 14px", borderRadius: 8, border: `1px solid ${TEALBDR}`, background: TEALDIM, color: TEAL, fontSize: "0.78rem", cursor: "pointer" }}>
                    <Download size={13} /> Export JSONL
                  </button>
                )}
              </div>

              {!hasActions ? (
                <div style={{ textAlign: "center", padding: "48px 24px", color: MUTED }}>
                  <div style={{ fontSize: "0.68rem", fontFamily: "monospace", letterSpacing: "0.08em", marginBottom: 8, animation: viewRelay?.connected ? "pulse 2s ease infinite" : undefined }}>
                    {relayCurrent && viewRelay?.connected ? "WAITING FOR FIRST ACTION" : relayCurrent ? "AGENT NOT CONNECTED" : "RELAY STATUS UNKNOWN"}
                  </div>
                  <div style={{ fontSize: "0.85rem" }}>
                    {relayCurrent && viewRelay?.connected
                      ? "Your agent is connected. Actions will appear here as it runs tasks."
                      : relayCurrent ? "Connect your agent using the command above, then run a task." : "Current audit evidence is unavailable or stale."}
                  </div>
                </div>
              ) : (
                <div style={{ overflowX: "auto" }}>
                  <table style={{ width: "100%", borderCollapse: "collapse", fontSize: "0.82rem" }}>
                    <thead>
                      <tr style={{ borderBottom: `1px solid ${BORDER}` }}>
                        {["#", "Action", "What it did", "Result", "Coverage", "When"].map(h => (
                          <th key={h} style={{ textAlign: "left", padding: "10px 14px", color: MUTED, fontWeight: 600, fontSize: "0.68rem", fontFamily: "monospace", letterSpacing: "0.06em", whiteSpace: "nowrap" }}>{h}</th>
                        ))}
                      </tr>
                    </thead>
                    <tbody>
                      {(viewAuditChain?.actions ?? []).map((a, i) => (
                        <tr key={a.action_id} style={{ borderBottom: `1px solid ${BORDER}`, background: i % 2 === 0 ? "transparent" : "rgba(255,255,255,0.012)" }}>
                          <td style={{ padding: "10px 14px", color: MUTED, fontFamily: "monospace", fontSize: "0.72rem" }}>{a.chain_seq}</td>
                          <td style={{ padding: "10px 14px", whiteSpace: "nowrap" }}>
                            <div style={{ display: "flex", alignItems: "center", gap: 6, color: MUTEDHI }}>
                              {ACTION_ICONS[a.action_type] ?? <Zap size={13} />}
                              <span style={{ fontSize: "0.78rem" }}>{ACTION_LABELS[a.action_type] ?? a.action_type}</span>
                            </div>
                          </td>
                          <td style={{ padding: "10px 14px", maxWidth: 300 }}>
                            <div style={{ color: MUTEDHI, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }} title={a.instruction}>{a.instruction}</div>
                            {a.result_summary && (
                              <div style={{ color: MUTED, fontSize: "0.72rem", marginTop: 2, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>→ {a.result_summary}</div>
                            )}
                          </td>
                          <td style={{ padding: "10px 14px" }}>
                            <div style={{ display: "flex", alignItems: "center", gap: 5 }}>
                              <div style={{ width: 7, height: 7, borderRadius: "50%", background: statusDot(a.status), flexShrink: 0 }} />
                              <span style={{ fontSize: "0.75rem", color: MUTEDHI, textTransform: "capitalize" }}>{a.status}</span>
                            </div>
                          </td>
                          <td style={{ padding: "10px 14px" }}>
                            <div style={{ display: "flex", flexWrap: "wrap", gap: 3 }}>
                              {(a.cmmc_controls ?? []).slice(0, 2).map(c => (
                                <span key={c} style={{ padding: "1px 6px", borderRadius: 4, background: BLUEDIM, border: `1px solid ${BLUEBDR}`, color: BLUE, fontSize: "0.65rem", fontFamily: "monospace" }}>{c}</span>
                              ))}
                              {(a.cmmc_controls ?? []).length > 2 && (
                                <span style={{ fontSize: "0.65rem", color: MUTED }}>+{(a.cmmc_controls ?? []).length - 2}</span>
                              )}
                              {!(a.cmmc_controls ?? []).length && <span style={{ color: MUTED, fontSize: "0.7rem" }}>—</span>}
                            </div>
                          </td>
                          <td style={{ padding: "10px 14px", color: MUTED, whiteSpace: "nowrap", fontSize: "0.72rem" }}>{fmtTs(a.created_at)}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>

            {/* Compliance section — always visible once CMMC data is loaded */}
            {viewCmmc !== null && (
              <div style={{ background: CARD, border: `1px solid ${BORDER}`, borderRadius: 14, padding: 24, display: "flex", flexDirection: "column", gap: 20 }}>
                <div style={{ display: "flex", alignItems: "flex-start", justifyContent: "space-between", flexWrap: "wrap", gap: 10 }}>
                  <div>
                    <div style={{ fontSize: "0.68rem", fontFamily: "monospace", color: MUTED, letterSpacing: "0.08em", marginBottom: 4 }}>COMPLIANCE COVERAGE</div>
                    {(viewCmmc?.practicesCovered ?? 0) > 0 ? (
                      <>
                        <div style={{ fontWeight: 700, fontSize: "1rem" }}>Your agent is building evidence automatically</div>
                        <div style={{ fontSize: "0.82rem", color: MUTED, marginTop: 4 }}>
                          Every completed action maps to the security controls it satisfies.
                        </div>
                      </>
                    ) : (
                      <>
                        <div style={{ fontWeight: 700, fontSize: "1rem" }}>Compliance evidence will appear here</div>
                        <div style={{ fontSize: "0.82rem", color: MUTED, marginTop: 4 }}>
                          Run a task with your agent — each action auto-maps to CMMC 2.0 Level 2 and NIST SP 800-53 controls.
                        </div>
                      </>
                    )}
                  </div>
                  {(viewCmmc?.practicesCovered ?? 0) > 0 && (
                    <button onClick={exportCompliance} style={{ display: "flex", alignItems: "center", gap: 6, padding: "7px 14px", borderRadius: 8, border: `1px solid ${BLUEBDR}`, background: BLUEDIM, color: BLUE, fontSize: "0.78rem", cursor: "pointer" }}>
                      <Download size={13} /> Export JSON
                    </button>
                  )}
                </div>

                <div style={{ display: "flex", flexDirection: "column", gap: 14 }}>
                  <ComplianceBar label="CMMC 2.0 Level 2" covered={viewCmmc?.practicesCovered ?? 0} total={110} color={TEAL} />
                  <NistBarInline base={base} sessionId={viewSessionId} previewCount={previewSnapshot?.nistControlsCovered} />
                </div>

                {/* CMMC practice tags */}
                {(viewCmmc?.practices?.length ?? 0) > 0 && (
                  <div>
                    <div style={{ fontSize: "0.72rem", color: MUTED, marginBottom: 8 }}>Practices with evidence</div>
                    <div style={{ display: "flex", flexWrap: "wrap", gap: 6 }}>
                      {viewCmmc!.practices.map(p => (
                        <div key={p.control} title={`${p.label} · ${p.evidenceCount} records`}>
                          <Pill color={BLUE}>{p.control}</Pill>
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            )}

            {/* Broken chain details */}
            {verifyCurrent && viewVerify && !viewVerify.valid && viewVerify.brokenLinks.length > 0 && (
              <div style={{ background: REDDIM, border: "1px solid rgba(248,113,113,0.25)", borderRadius: 12, padding: 20 }}>
                <div style={{ display: "flex", gap: 10, marginBottom: 12 }}>
                  <ShieldAlert size={18} style={{ color: RED, flexShrink: 0, marginTop: 1 }} />
                  <div>
                    <div style={{ fontWeight: 700, fontSize: "0.95rem", color: RED }}>Chain integrity issue</div>
                    <div style={{ fontSize: "0.82rem", color: MUTED, marginTop: 4, lineHeight: 1.5 }}>
                      {viewVerify.brokenLinks.length} record{viewVerify.brokenLinks.length !== 1 ? "s" : ""} failed verification. This may indicate tampering or a data sync problem.
                    </div>
                  </div>
                </div>
                {viewVerify.brokenLinks.map(b => (
                  <div key={b.actionId} style={{ background: "rgba(248,113,113,0.08)", borderRadius: 7, padding: "8px 12px", marginTop: 8, fontSize: "0.78rem", color: RED, fontFamily: "monospace" }}>
                    Record #{b.seq}: {b.reason ?? "hash mismatch"}
                  </div>
                ))}
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}

// ── NIST bar (fetches separately) ─────────────────────────────────────────────
function NistBarInline({ base, sessionId, previewCount }: { base: string; sessionId: string; previewCount?: number }) {
  const [nist, setNist] = useState<{ controlsCovered: number } | null>(null);
  useEffect(() => {
    if (typeof previewCount === "number") {
      setNist({ controlsCovered: previewCount });
      return;
    }
    fetch(`${base}/lsoa/compliance/nist`, { headers: { ...apiHeaders(), "x-lsoa-session-id": sessionId } })
      .then(r => r.ok ? r.json() : null).then(d => d && setNist(d)).catch(() => {});
  }, [base, sessionId, previewCount]);
  if (!nist) return null;
  return <ComplianceBar label="NIST SP 800-53 Rev 5" covered={nist.controlsCovered} total={325} color={VIOLET} />;
}
