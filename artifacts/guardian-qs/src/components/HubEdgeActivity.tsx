import { useCallback, useEffect, useRef, useState } from "react";
import { Activity, ArrowUpRight, CheckCircle2, Clock3, HardDrive, Radio, RefreshCw, ShieldCheck, ShieldQuestion, TriangleAlert } from "lucide-react";
import { apiHeaders, getApiBase } from "@/lib/api";

type SignedNode = {
  nodeId: string;
  role: string | null;
  status: "online" | "stale" | "enrolled";
  lastVerifiedAt: string | null;
  lastReceivedAt: string | null;
  receiptHash: string | null;
  epochSeq: number | string | null;
  payload: { health?: unknown; [key: string]: unknown } | null;
};
type MineSnapshot = { nodes: SignedNode[]; freshnessSeconds: number; capturedAt: string };
type FieldReceipt = {
  receiptId: string;
  type: string;
  sequence: number | string;
  eventTs: string | null;
  originalBytes: number | null;
  compressionRatio: number | null;
  chainHead: string | null;
  hubChainTag: string | null;
  verification: "verified" | "failed" | "unknown";
  chainValid: boolean | null;
  failedBlocksCount: number | null;
};
type FieldNode = {
  nodeId: string; nodeLabel: string; mode: string; active: boolean;
  lastHeartbeatAt: string | null; lastReceiptAt: string | null;
  heartbeatCounters?: { uptimeMs: number | null; sessionsTotal: number | null; blocksTotal: number | null; sequence: number | null } | null;
  heartbeatStatus: "recent" | "stale" | "never";
  latestReceipt: FieldReceipt | null;
};
type FieldSnapshot = { ok: boolean; scope: "owner" | "global_operator_only"; capturedAt: string; freshnessSeconds: number; nodes: FieldNode[]; totalNodes?: number; truncated?: boolean };
type OwnerCandidate = { piKeyId: string; ownerId: string; nodeId?: string | null; lastVerifiedAt?: string | null; latestVerifiedAt?: string | null };
type CandidatesSnapshot = { ok: true; candidates: OwnerCandidate[] };
type DeliveryIncident = {
  id: number; nodeId: string; keyId: string;
  status: "open" | "recovered" | "retired";
  openedAt: string; lastVerifiedAt: string | null; recoveredAt: string | null;
  reason: "signed_receipt_stale";
};
type AlertsSnapshot = {
  ok: true; capturedAt: string; evaluatedAt: string | null; source: "hub_verified_signed_receipts";
  freshnessSeconds: 150; alerts: DeliveryIncident[]; total: number; openTotal: number; truncated: boolean;
};
type ReadState<T> = { kind: "loading" | "ready" | "limited" | "error"; data: T | null; message?: string };

function validTime(value: unknown): value is string {
  return typeof value === "string" && Number.isFinite(Date.parse(value));
}
function current(value: string | null | undefined, seconds: number, now: number) {
  if (!validTime(value) || !Number.isFinite(seconds) || seconds <= 0) return false;
  const age = now - Date.parse(value);
  return age >= 0 && age <= seconds * 1000;
}
function when(value: string | null | undefined) {
  return validTime(value) ? new Date(value).toLocaleString() : "Not available";
}
function hash(value: string | null | undefined) {
  return value ? (value.length > 22 ? `${value.slice(0, 12)}…${value.slice(-8)}` : value) : "Not available";
}
function isMine(value: unknown): value is MineSnapshot {
  if (!value || typeof value !== "object") return false;
  const v = value as Partial<MineSnapshot>;
  return validTime(v.capturedAt) && typeof v.freshnessSeconds === "number" &&
    v.freshnessSeconds > 0 && Array.isArray(v.nodes) &&
    v.nodes.every(n => n && typeof n.nodeId === "string" &&
      (n.role === null || typeof n.role === "string") && ["online", "stale", "enrolled"].includes(n.status));
}
function isField(value: unknown): value is FieldSnapshot {
  if (!value || typeof value !== "object") return false;
  const v = value as Partial<FieldSnapshot>;
  return v.ok === true && (v.scope === "owner" || v.scope === "global_operator_only") && validTime(v.capturedAt) &&
    typeof v.freshnessSeconds === "number" && v.freshnessSeconds > 0 &&
    (v.totalNodes === undefined || (Number.isInteger(v.totalNodes) && v.totalNodes >= 0)) &&
    (v.truncated === undefined || typeof v.truncated === "boolean") &&
    Array.isArray(v.nodes) && v.nodes.every(n => n && typeof n.nodeId === "string" &&
      typeof n.nodeLabel === "string" && typeof n.active === "boolean" &&
      ["recent", "stale", "never"].includes(n.heartbeatStatus) &&
      (n.heartbeatCounters == null || (["uptimeMs", "sessionsTotal", "blocksTotal", "sequence"] as const)
        .every(key => n.heartbeatCounters?.[key] == null ||
          (typeof n.heartbeatCounters?.[key] === "number" && Number.isSafeInteger(n.heartbeatCounters[key]) && n.heartbeatCounters[key]! >= 0))) &&
      (n.latestReceipt == null || (typeof n.latestReceipt.receiptId === "string" &&
        ["verified", "failed", "unknown"].includes(n.latestReceipt.verification))));
}
function isCandidates(value: unknown): value is CandidatesSnapshot {
  if (!value || typeof value !== "object") return false;
  const v = value as Partial<CandidatesSnapshot>;
  return v.ok === true && Array.isArray(v.candidates) &&
    v.candidates.every(c => c && typeof c.piKeyId === "string" && typeof c.ownerId === "string" &&
      (c.nodeId == null || typeof c.nodeId === "string"));
}
function isAlerts(value: unknown): value is AlertsSnapshot {
  if (!value || typeof value !== "object") return false;
  const v = value as Partial<AlertsSnapshot>;
  return v.ok === true && v.source === "hub_verified_signed_receipts" &&
    validTime(v.capturedAt) && (v.evaluatedAt === null || validTime(v.evaluatedAt)) && v.freshnessSeconds === 150 &&
    Number.isSafeInteger(v.total) && v.total! >= 0 &&
    Number.isSafeInteger(v.openTotal) && v.openTotal! >= 0 && v.openTotal! <= v.total! &&
    typeof v.truncated === "boolean" &&
    Array.isArray(v.alerts) && v.total! >= v.alerts.length &&
    v.openTotal! >= v.alerts.filter(a => a?.status === "open").length &&
    v.alerts.every(a => a && Number.isSafeInteger(a.id) && a.id > 0 && typeof a.nodeId === "string" &&
      typeof a.keyId === "string" && ["open", "recovered", "retired"].includes(a.status) &&
      a.reason === "signed_receipt_stale" && validTime(a.openedAt) &&
      (a.lastVerifiedAt === null || validTime(a.lastVerifiedAt)) &&
      (a.recoveredAt === null || validTime(a.recoveredAt)));
}

async function read<T>(path: string, validate: (v: unknown) => v is T, signal: AbortSignal, noStore = false): Promise<ReadState<T>> {
  try {
    const response = await fetch(`${getApiBase()}${path}`, { credentials: "include", headers: apiHeaders(), signal, ...(noStore ? { cache: "no-store" as const } : {}) });
    if (response.status === 403) return { kind: "limited", data: null };
    if (!response.ok) throw new Error(`HTTP ${response.status}`);
    const data: unknown = await response.json();
    if (!validate(data)) throw new Error("Unexpected response");
    return { kind: "ready", data };
  } catch (error) {
    return { kind: "error", data: null, message: error instanceof Error ? error.message : "Request failed" };
  }
}
function isOwnerField(value: unknown): value is FieldSnapshot {
  return isField(value) && value.scope === "owner";
}
function isGlobalField(value: unknown): value is FieldSnapshot {
  return isField(value) && value.scope === "global_operator_only";
}

const skeleton = <div className="space-y-3 animate-pulse" aria-label="Loading activity"><div className="h-12 rounded-lg bg-slate-700/40" /><div className="h-12 rounded-lg bg-slate-700/25" /></div>;

export function HubEdgeActivity({ enabled }: { enabled: boolean }) {
  const [mine, setMine] = useState<ReadState<MineSnapshot>>({ kind: "loading", data: null });
  const [alerts, setAlerts] = useState<ReadState<AlertsSnapshot>>({ kind: "loading", data: null });
  const [field, setField] = useState<ReadState<FieldSnapshot>>({ kind: "loading", data: null });
  const [global, setGlobal] = useState<ReadState<FieldSnapshot>>({ kind: "loading", data: null });
  const [candidates, setCandidates] = useState<ReadState<CandidatesSnapshot>>({ kind: "loading", data: null });
  const [selectedNode, setSelectedNode] = useState("");
  const [selectedKey, setSelectedKey] = useState("");
  const [confirming, setConfirming] = useState(false);
  const [binding, setBinding] = useState(false);
  const [bindingMessage, setBindingMessage] = useState<{ kind: "success" | "error" | "conflict" | "limited"; text: string } | null>(null);
  const [now, setNow] = useState(() => Date.now());
  const request = useRef<AbortController | null>(null);
  const refresh = useCallback(async () => {
    if (!enabled) return;
    request.current?.abort();
    const controller = new AbortController();
    request.current = controller;
    const [mineResult, fieldResult, globalResult, candidatesResult, alertsResult] = await Promise.all([
      read("/api/telemetry/signed-fleet/mine", isMine, controller.signal),
      read("/api/nucleus/field/telemetry-mine", isOwnerField, controller.signal),
      read("/api/nucleus/field/telemetry-summary", isGlobalField, controller.signal),
      read("/api/nucleus/field/owner-candidates", isCandidates, controller.signal),
      read("/api/telemetry/alerts/mine", isAlerts, controller.signal, true),
    ]);
    if (controller.signal.aborted) return;
    setMine(mineResult);
    setField(fieldResult);
    setGlobal(globalResult);
    setCandidates(candidatesResult);
    setAlerts(alertsResult);
    setNow(Date.now());
  }, [enabled]);
  useEffect(() => {
    if (!enabled) {
      request.current?.abort();
      setMine({ kind: "loading", data: null });
      setAlerts({ kind: "loading", data: null });
      setField({ kind: "loading", data: null });
      setGlobal({ kind: "loading", data: null });
      setCandidates({ kind: "loading", data: null });
      setSelectedNode("");
      setSelectedKey("");
      setConfirming(false);
      setBindingMessage(null);
      return;
    }
    void refresh();
    const poll = window.setInterval(() => { void refresh(); }, 30_000);
    const clock = window.setInterval(() => setNow(Date.now()), 5_000);
    return () => { request.current?.abort(); window.clearInterval(poll); window.clearInterval(clock); };
  }, [enabled, refresh]);
  const mineCurrent = mine.kind === "ready" && !!mine.data && current(mine.data.capturedAt, mine.data.freshnessSeconds, now);
  const alertsCurrent = alerts.kind === "ready" && !!alerts.data &&
    current(alerts.data.capturedAt, alerts.data.freshnessSeconds, now) &&
    current(alerts.data.evaluatedAt, alerts.data.freshnessSeconds, now);
  const visibleOpen = alertsCurrent ? alerts.data!.alerts.filter(a => a.status === "open").length : null;
  const fieldCurrent = field.kind === "ready" && !!field.data && current(field.data.capturedAt, field.data.freshnessSeconds, now);
  const online = mineCurrent ? mine.data!.nodes.filter(n => n.status === "online" && current(n.lastVerifiedAt, mine.data!.freshnessSeconds, now)).length : null;
  const adminReady = global.kind === "ready" && !!global.data &&
    current(global.data.capturedAt, global.data.freshnessSeconds, now) && candidates.kind === "ready";
  // Global summary does not expose owner IDs. Never infer unassigned status by subtracting this owner's nodes:
  // other customers' assigned nodes would be indistinguishable. The binding endpoint is authoritative.
  const availableNodes = adminReady ? global.data!.nodes : [];
  const chosenCandidate = candidates.data?.candidates.find(c => c.piKeyId === selectedKey);
  const bindOwner = async () => {
    if (!adminReady || !selectedNode || !chosenCandidate || !confirming || binding) return;
    setBinding(true);
    setBindingMessage(null);
    try {
      const response = await fetch(`${getApiBase()}/api/nucleus/field/nodes/${encodeURIComponent(selectedNode)}/owner`, {
        method: "PUT", credentials: "include",
        headers: { ...apiHeaders(), "Content-Type": "application/json" },
        body: JSON.stringify({ piKeyId: chosenCandidate.piKeyId }),
      });
      if (response.status === 403) {
        setGlobal({ kind: "limited", data: null });
        setCandidates({ kind: "limited", data: null });
        setBindingMessage({ kind: "limited", text: "Access limited. Super-admin authorization is required to bind owners." });
      } else if (response.status === 409) {
        setBindingMessage({ kind: "conflict", text: "Binding blocked (409): this node is already assigned, or an unassigned node has historical telemetry. No owner was changed." });
      } else if (!response.ok) {
        setBindingMessage({ kind: "error", text: `Binding failed (HTTP ${response.status}). No ownership change confirmed.` });
      } else {
        const result: unknown = await response.json();
        if (!result || typeof result !== "object" || (result as { ok?: boolean }).ok !== true) throw new Error("Unexpected binding response");
        setBindingMessage({ kind: "success", text: "Owner binding confirmed by the Hub. Refreshing scoped and operator snapshots." });
        setSelectedNode("");
        setSelectedKey("");
        await refresh();
      }
    } catch {
      setBindingMessage({ kind: "error", text: "Binding result unknown. Check the operator summary before retrying." });
    } finally {
      setConfirming(false);
      setBinding(false);
    }
  };

  return (
    <section className="rounded-xl border border-sky-400/25 bg-[#0D1627] overflow-hidden" data-testid="section-hub-edge-activity">
      <div className="px-4 sm:px-6 py-5 border-b border-white/10 bg-gradient-to-r from-sky-400/[0.07] via-transparent to-violet-400/[0.05] flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <div className="flex items-center gap-2 text-[10px] uppercase tracking-[0.18em] text-sky-300 font-semibold"><Activity className="w-3.5 h-3.5" /> Hub + Edge activity <span className="text-slate-500 font-normal tracking-normal normal-case">/ read only</span></div>
          <h2 className="mt-2 text-lg font-semibold tracking-tight text-slate-100">What the fleet has reported</h2>
          <p className="text-[11px] leading-relaxed text-slate-400 mt-1 max-w-2xl">Your signed fleet and explicitly owner-bound Nucleus field nodes are separate sources. Neither establishes physical connection or codec health.</p>
        </div>
        <button type="button" data-testid="button-refresh-hub-edge" onClick={() => void refresh()} disabled={!enabled}
          className="self-start sm:self-auto inline-flex items-center gap-2 rounded-lg border border-sky-400/30 bg-sky-400/10 px-3 py-2 text-xs text-sky-200 hover:bg-sky-400/20 disabled:opacity-40 transition-colors">
          <RefreshCw className="w-3.5 h-3.5" /> Check again
        </button>
      </div>
      <div className="grid grid-cols-1 lg:grid-cols-2">
        <div className="p-4 sm:p-6 lg:border-r border-white/10">
          <div className="flex items-start justify-between gap-3 mb-5">
            <div><p className="text-[10px] uppercase tracking-[0.15em] text-sky-300">01 / Your signed fleet</p><h3 className="mt-1 text-sm font-semibold text-slate-100">Mine presence</h3></div>
            <span data-testid="status-signed-fleet" className={`text-[11px] rounded-full border px-2.5 py-1 ${mineCurrent ? "border-emerald-400/25 text-emerald-300 bg-emerald-400/10" : "border-amber-400/25 text-amber-300 bg-amber-400/10"}`}>
              {mineCurrent ? `${online} reporting now` : "Status unknown"}
            </span>
          </div>
          {mine.kind === "loading" && enabled ? skeleton :
            mine.kind === "limited" ? <p data-testid="status-signed-limited" className="text-xs text-amber-300">Access limited. Your signed-fleet presence is not available to this session.</p> :
            mine.kind === "error" ? <p data-testid="status-signed-error" role="alert" className="text-xs text-amber-300">Signed-fleet status unknown · {mine.message}. Try refreshing.</p> :
            !mineCurrent ? <p data-testid="status-signed-stale" className="text-xs text-amber-300">Signed-fleet snapshot is stale. Current presence is unknown.</p> :
            mine.data!.nodes.length === 0 ? <div data-testid="status-signed-empty" className="rounded-lg border border-dashed border-white/15 p-5 text-center"><Radio className="w-5 h-5 text-slate-500 mx-auto mb-2" /><p className="text-xs text-slate-200">No signed nodes in your fleet yet</p><p className="text-[11px] text-slate-500 mt-1">Enrollment and signed receipts will appear here when available.</p></div> :
            <div className="space-y-2">{mine.data!.nodes.map((node, i) => {
              const presence = node.status === "enrolled" ? "Enrolled · no current receipt" : node.status === "online" && current(node.lastVerifiedAt, mine.data!.freshnessSeconds, now) ? "Signed presence current" : node.status === "stale" ? "Signed presence stale" : "Presence unknown";
              const good = presence === "Signed presence current";
              return <div key={`${node.nodeId}-${i}`} data-testid={`card-signed-node-${i}`} className="rounded-lg border border-white/10 bg-[#101D2F] p-3.5">
                <div className="flex flex-wrap items-center justify-between gap-2"><span className="text-xs text-slate-100 font-medium break-all">{node.nodeId}</span><span data-testid={`status-signed-node-${i}`} className={`text-[10px] ${good ? "text-emerald-300" : "text-amber-300"}`}>{presence}</span></div>
                <div className="mt-1 text-[10px] uppercase tracking-wider text-slate-500" data-testid={`text-signed-role-${i}`}>{node.role ?? "Role unknown"} node</div>
                <div className="mt-3 grid grid-cols-1 sm:grid-cols-2 gap-1.5 text-[11px] text-slate-400"><span>Last verified <span className="text-slate-200">{when(node.lastVerifiedAt)}</span></span><span>Last received <span className="text-slate-200">{when(node.lastReceivedAt)}</span></span><span>Epoch <span className="text-slate-200">{node.epochSeq ?? "Not available"}</span></span><span className="break-all">Receipt <span title={node.receiptHash ?? undefined} className="text-slate-200">{hash(node.receiptHash)}</span></span></div>
                {node.payload?.health != null && <p className="mt-2 text-[11px] text-slate-400">Reported health: <span className="text-slate-200">{typeof node.payload.health === "string" || typeof node.payload.health === "number" ? String(node.payload.health) : "Details reported"}</span></p>}
              </div>;
            })}</div>}
          <p className="mt-4 text-[10px] leading-relaxed text-slate-500">Source: owner-scoped signed-fleet telemetry · captured {mineCurrent ? when(mine.data?.capturedAt) : "unknown"} · refreshes every 30s. Enrolled means no current signed receipt; stale or failed reads never count as online. Offline physical state cannot be established by this source.</p>
        </div>
        <div className="p-4 sm:p-6 border-t lg:border-t-0 border-white/10">
          <div className="flex items-start justify-between gap-3 mb-5">
            <div><p className="text-[10px] uppercase tracking-[0.15em] text-violet-300">02 / Your bound field nodes</p><h3 className="mt-1 text-sm font-semibold text-slate-100">Nucleus field summary</h3></div>
            <span data-testid="status-field-summary" className={`text-[11px] rounded-full border px-2.5 py-1 ${fieldCurrent ? "border-violet-400/25 text-violet-200 bg-violet-400/10" : "border-amber-400/25 text-amber-300 bg-amber-400/10"}`}>{fieldCurrent ? "Current snapshot" : field.kind === "limited" ? "Access limited" : "Status unknown"}</span>
          </div>
          {field.kind === "loading" && enabled ? skeleton :
            field.kind === "limited" ? <div data-testid="status-field-limited" className="rounded-lg border border-dashed border-amber-400/25 p-5"><ShieldQuestion className="w-5 h-5 text-amber-300 mb-2" /><p className="text-xs text-slate-200">Verified owner access required</p><p className="mt-1 text-[11px] text-slate-400">Your field view is restricted. This is not an empty fleet.</p></div> :
            field.kind === "error" ? <p data-testid="status-field-error" role="alert" className="text-xs text-amber-300">Field activity unknown · {field.message}. Try refreshing.</p> :
            !fieldCurrent ? <p data-testid="status-field-stale" className="text-xs text-amber-300">Field snapshot is stale. Heartbeats and receipt checks are unknown.</p> :
            <div>
            <p data-testid="text-field-coverage" className="mb-3 text-[11px] text-slate-400">Coverage: {field.data!.nodes.length} shown{field.data!.totalNodes !== undefined ? ` of ${field.data!.totalNodes} total` : " · total not provided"}{field.data!.truncated ? " · response truncated" : ""}</p>
            {field.data!.nodes.length === 0 ? <div data-testid="status-field-empty" className="rounded-lg border border-dashed border-white/15 p-5 text-center"><HardDrive className="w-5 h-5 text-slate-500 mx-auto mb-2" /><p className="text-xs text-slate-200">No field nodes bound to your verified owner</p><p className="text-[11px] text-slate-500 mt-1">An operator must explicitly bind a field node before it appears here. Unassigned nodes are not shown.</p></div> :
            <div className="space-y-2">{field.data!.nodes.map((node, i) => {
              const heartbeat = node.heartbeatStatus === "recent" && current(node.lastHeartbeatAt, field.data!.freshnessSeconds, now) ? "Recent heartbeat" : node.heartbeatStatus === "never" ? "No heartbeat yet" : "Heartbeat stale or unknown";
              const receipt = node.latestReceipt;
              return <div key={`${node.nodeId}-${i}`} data-testid={`card-field-node-${i}`} className="rounded-lg border border-white/10 bg-[#101D2F] p-3.5">
                <div className="flex flex-wrap justify-between items-start gap-2"><div><p className="text-xs text-slate-100 font-medium">{node.nodeLabel || node.nodeId}</p><p className="text-[10px] text-slate-500 mt-0.5 break-all">{node.nodeId} · {node.mode || "mode unknown"} · {node.active ? "active flag set" : "inactive flag set"}</p></div><span data-testid={`status-field-heartbeat-${i}`} className={`text-[10px] ${heartbeat === "Recent heartbeat" ? "text-emerald-300" : "text-amber-300"}`}>{heartbeat}</span></div>
                <div className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-[11px] text-slate-400"><span>Heartbeat <span className="text-slate-200">{when(node.lastHeartbeatAt)}</span></span><span>Last receipt <span className="text-slate-200">{when(node.lastReceiptAt)}</span></span></div>
                 {node.heartbeatCounters && <div data-testid={`text-field-work-${i}`} className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-[11px] text-slate-400">
                   <span>Node-reported uptime <span className="text-slate-200">{node.heartbeatCounters.uptimeMs == null ? "Unknown" : `${(node.heartbeatCounters.uptimeMs / 3_600_000).toFixed(1)} h`}</span></span>
                   <span>Sessions <span className="text-slate-200">{node.heartbeatCounters.sessionsTotal?.toLocaleString() ?? "Unknown"}</span></span>
                   <span>Blocks <span className="text-slate-200">{node.heartbeatCounters.blocksTotal?.toLocaleString() ?? "Unknown"}</span></span>
                   <span>Heartbeat sequence <span className="text-slate-200">{node.heartbeatCounters.sequence?.toLocaleString() ?? "Unknown"}</span></span>
                 </div>}
                {receipt ? <div className="mt-3 pt-3 border-t border-white/10 text-[11px]">
                  <div className="flex flex-wrap justify-between gap-2"><span className="text-violet-200 flex items-center gap-1"><ShieldCheck className="w-3 h-3" /> Latest receipt · {receipt.type} #{receipt.sequence}</span><span className="text-slate-500">{when(receipt.eventTs)}</span></div>
                  <p className="mt-1 text-slate-500 break-all">ID {receipt.receiptId} · original {typeof receipt.originalBytes === "number" ? `${receipt.originalBytes.toLocaleString()} bytes` : "size unknown"}</p>
                   <div className="mt-2 grid grid-cols-1 sm:grid-cols-2 gap-1.5 text-slate-400">
                    <span data-testid={`status-field-verification-${i}`}>Hub re-verification (Ed25519 + Hub HMAC): <strong className={receipt.verification === "verified" ? "text-emerald-300" : receipt.verification === "failed" ? "text-red-300" : "text-amber-300"}>{receipt.verification}</strong></span>
                    <span data-testid={`status-field-decode-${i}`}>Node-reported decode result: <strong className={receipt.failedBlocksCount === 0 ? "text-emerald-300" : receipt.failedBlocksCount != null && receipt.failedBlocksCount > 0 ? "text-red-300" : "text-amber-300"}>{receipt.failedBlocksCount === 0 ? "No failed blocks reported" : receipt.failedBlocksCount != null && receipt.failedBlocksCount > 0 ? `${receipt.failedBlocksCount} failed blocks` : "Unknown"}</strong></span>
                     <span>Edge CRTA head (node-reported): <span title={receipt.chainHead ?? undefined} className="text-slate-200 break-all">{hash(receipt.chainHead)}</span></span>
                     <span>Hub chain tag (Hub-recorded): <span title={receipt.hubChainTag ?? undefined} className="text-slate-200 break-all">{hash(receipt.hubChainTag)}</span></span>
                     <span>Edge chain result (node-reported): <span className="text-slate-200">{receipt.chainValid === true ? "Valid" : receipt.chainValid === false ? "Invalid" : "Unknown"}</span></span>
                    <span data-testid={`text-field-compression-${i}`}>Node-reported ratio (signed receipt): <span className="text-slate-200">{receipt.verification === "verified" && typeof receipt.compressionRatio === "number" && Number.isFinite(receipt.compressionRatio) && receipt.compressionRatio > 0 ? `${receipt.compressionRatio.toFixed(2)}×` : "Not available"}</span></span>
                  </div>
                </div> : <p className="mt-3 pt-3 border-t border-white/10 text-[11px] text-slate-500">No receipt reported. Verification, decode and compression unknown.</p>}
              </div>;
            })}</div>}</div>}
          <p className="mt-4 text-[10px] leading-relaxed text-slate-500">Source: owner-scoped GET /api/nucleus/field/telemetry-mine · captured {fieldCurrent ? when(field.data?.capturedAt) : "unknown"}. Explicit owner binding only; no node-ID matching against your signed fleet. Ratio is displayed only on a Hub-verified receipt, and is the node-reported original/nibble-packed factor, not measured transmitted bytes or fleet savings. Edge-reported chain and decode results are distinct from Hub cryptographic re-verification.</p>
        </div>
      </div>
      <div className="border-t border-sky-400/20 bg-[#0A1929] px-4 sm:px-6 py-5" data-testid="section-signed-delivery-incidents">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <p className="text-[10px] uppercase tracking-[0.15em] text-sky-300">03 / Your signed delivery incidents</p>
            <h3 className="mt-1 text-sm font-semibold text-slate-100">Receipt delivery watch</h3>
            <p className="mt-1 max-w-2xl text-[11px] leading-relaxed text-slate-400">A Hub-evaluated gap in verified signed receipts, not a physical offline-device diagnosis. An incident record does not prove Pi presence or connection.</p>
          </div>
          <span data-testid="status-delivery-summary" className={`rounded-full border px-2.5 py-1 text-[11px] ${alertsCurrent && alerts.data!.openTotal === 0 ? "border-sky-400/25 bg-sky-400/10 text-sky-200" : "border-amber-400/25 bg-amber-400/10 text-amber-300"}`}>
            {alertsCurrent ? `${alerts.data!.openTotal} open total` : "Status unknown"}
          </span>
        </div>
        <div className="mt-4">
          {alerts.kind === "loading" && enabled ? skeleton :
            alerts.kind === "limited" ? <p data-testid="status-delivery-limited" className="text-xs text-amber-300">Access limited. Owner-scoped delivery incidents are unavailable; this is not an empty incident list.</p> :
            alerts.kind === "error" ? <p data-testid="status-delivery-error" role="alert" className="text-xs text-amber-300">Delivery incident status unknown · {alerts.message}. Use Check again to retry.</p> :
            !alertsCurrent ? <p data-testid="status-delivery-stale" className="text-xs text-amber-300">Delivery incident evaluation is missing or stale. Current incident status is unknown; use Check again to retry.</p> :
            <div>
              <p data-testid="text-delivery-coverage" className="mb-3 text-[11px] text-slate-400">{alerts.data!.alerts.length} shown of {alerts.data!.total} total · {visibleOpen} of {alerts.data!.openTotal} open visible{alerts.data!.truncated ? " · response truncated; more incident history may exist" : ""} · evaluated {when(alerts.data!.evaluatedAt)}</p>
              {visibleOpen! < alerts.data!.openTotal && <p data-testid="status-delivery-open-not-visible" role="alert" className="mb-3 rounded-lg border border-amber-400/30 bg-amber-400/10 px-3 py-2 text-xs text-amber-200">{alerts.data!.openTotal - visibleOpen!} open incident{alerts.data!.openTotal - visibleOpen! === 1 ? "" : "s"} not visible in this response. The visible list is not a complete picture of open delivery incidents.</p>}
              {alerts.data!.alerts.length === 0 && alerts.data!.openTotal === 0 ?
                <div data-testid="status-delivery-empty" className="rounded-lg border border-dashed border-sky-400/20 px-4 py-5 text-center"><ShieldCheck className="mx-auto mb-2 h-5 w-5 text-sky-300/60" /><p className="text-xs text-slate-200">No delivery incidents in this owner snapshot</p><p className="mt-1 text-[11px] text-slate-500">This does not confirm that any Pi is online.</p></div> :
                alerts.data!.alerts.length === 0 ? null :
                <div className="grid grid-cols-1 xl:grid-cols-2 gap-2">{alerts.data!.alerts.map((incident, i) =>
                  <div key={incident.id} data-testid={`card-delivery-incident-${i}`} className="rounded-lg border border-white/10 bg-[#101D2F] p-3.5">
                    <div className="flex items-start justify-between gap-3"><div className="min-w-0"><p className="flex items-center gap-1.5 text-xs font-medium text-slate-100 break-all"><TriangleAlert className="h-3.5 w-3.5 shrink-0 text-amber-300" />{incident.nodeId}</p><p className="mt-1 text-[10px] text-slate-500 break-all">Key {incident.keyId} · Incident {incident.id}</p></div>
                      <span data-testid={`status-delivery-incident-${i}`} className={`shrink-0 rounded border px-2 py-0.5 text-[10px] ${incident.status === "open" ? "border-amber-400/30 text-amber-200" : "border-slate-500/30 text-slate-300"}`}>{incident.status === "open" ? "Open · receipts stale" : incident.status === "recovered" ? "Recovered · service evaluation" : "Retired · no longer monitored"}</span></div>
                    <div className="mt-3 flex flex-wrap gap-x-4 gap-y-1 border-t border-white/10 pt-2 text-[11px] text-slate-400">
                      <span>Opened <span className="text-slate-200">{when(incident.openedAt)}</span></span>
                      <span>Last verified <span className="text-slate-200">{when(incident.lastVerifiedAt)}</span></span>
                      {incident.status === "recovered" && <span>Recovery recorded <span className="text-slate-200">{when(incident.recoveredAt)}</span></span>}
                    </div>
                  </div>)}</div>}
            </div>}
        </div>
        <p className="mt-3 text-[10px] leading-relaxed text-slate-500">Source: owner-scoped Hub-verified signed receipts · evaluated snapshot, refreshes every 30s. Recovered means the service recorded recovery, not that the device is physically online now. No alert is used as presence evidence.</p>
      </div>
      {!adminReady && (global.kind === "error" || candidates.kind === "error" || global.kind === "ready" || candidates.kind === "ready") &&
        <div data-testid="status-field-management-unavailable" role="status" className="border-t border-amber-400/20 px-4 sm:px-6 py-4 text-xs text-amber-300">
          Operator binding unavailable. Global inventory: {global.kind === "error" ? `read failed (${global.message})` : global.kind === "limited" ? "access limited" : global.kind === "ready" ? "snapshot stale or incomplete" : "loading"}.
          {" "}Verified Pi keys: {candidates.kind === "error" ? `read failed (${candidates.message})` : candidates.kind === "limited" ? "access limited" : candidates.kind === "ready" ? "available" : "loading"}. No binding can be confirmed from this view.
        </div>}
      {adminReady && <div className="border-t border-violet-400/20 bg-violet-400/[0.035] px-4 sm:px-6 py-5" data-testid="section-field-owner-management">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div><p className="text-[10px] uppercase tracking-[0.16em] text-violet-300">03 / Super-admin · global operator scope</p><h3 className="mt-1 text-sm font-semibold text-slate-100">Explicit field ownership</h3>
            <p className="mt-1 text-[11px] text-slate-400 max-w-3xl">Global field inventory: {global.data!.nodes.length} shown{global.data!.totalNodes !== undefined ? ` of ${global.data!.totalNodes}` : ""}{global.data!.truncated ? " · truncated" : ""}. This is operator-only data, not your signed fleet or your personal field view. The inventory does not identify which nodes are unassigned; the Hub enforces that at binding.</p></div>
          <span className="text-[10px] rounded-full border border-violet-400/25 text-violet-200 px-2.5 py-1">Operator only</span>
        </div>
        <p className="mt-4 text-[11px] text-amber-200">A Pi key with a verified receipt is not proof it belongs to the same physical field node. Independently confirm the assignment before binding. No identifier matching or automatic selection is performed.</p>
        <div className="mt-4 grid grid-cols-1 sm:grid-cols-2 gap-3 max-w-3xl">
          <label className="text-[11px] text-slate-400 flex flex-col gap-1">Field node (select explicitly)
            <select data-testid="select-field-node" className="bg-[#101D2F] border border-white/20 rounded-lg px-3 py-2 text-xs text-slate-100" value={selectedNode} onChange={e => { setSelectedNode(e.target.value); setConfirming(false); setBindingMessage(null); }}>
              <option value="">Choose a field node</option>{availableNodes.map(n => <option key={n.nodeId} value={n.nodeId}>{n.nodeLabel || n.nodeId} · {n.nodeId}</option>)}
            </select>
          </label>
          <label className="text-[11px] text-slate-400 flex flex-col gap-1">Verified Pi key (select explicitly)
            <select data-testid="select-pi-key" className="bg-[#101D2F] border border-white/20 rounded-lg px-3 py-2 text-xs text-slate-100" value={selectedKey} onChange={e => { setSelectedKey(e.target.value); setConfirming(false); setBindingMessage(null); }}>
              <option value="">Choose a Pi key</option>{candidates.data!.candidates.map(c => <option key={c.piKeyId} value={c.piKeyId}>{c.piKeyId} · owner {c.ownerId}</option>)}
            </select>
          </label>
        </div>
        {availableNodes.length === 0 && <p className="mt-3 text-xs text-slate-400">No field nodes in the current operator inventory.</p>}
        {candidates.data!.candidates.length === 0 && <p className="mt-3 text-xs text-slate-400">No active Pi keys with verified receipts and an owner are available.</p>}
        {selectedNode && chosenCandidate && !confirming && <button type="button" data-testid="button-review-binding" onClick={() => setConfirming(true)} className="mt-4 rounded-lg border border-violet-400/40 px-3 py-2 text-xs text-violet-200 hover:bg-violet-400/10">Review binding</button>}
        {confirming && chosenCandidate && selectedNode && <div className="mt-4 max-w-3xl rounded-lg border border-amber-400/30 bg-amber-400/[0.05] p-4" data-testid="confirm-field-binding">
          <p className="text-xs font-semibold text-amber-200">Confirm explicit owner assignment</p>
          <dl className="mt-2 grid grid-cols-1 sm:grid-cols-2 gap-2 text-[11px] text-slate-300">
            <div>Field node: <strong className="text-slate-100 break-all">{selectedNode}</strong></div>
            <div>Pi key: <strong className="text-slate-100 break-all">{chosenCandidate.piKeyId}</strong></div>
            <div>Verified owner: <strong className="text-slate-100 break-all">{chosenCandidate.ownerId}</strong></div>
            <div>Pi receipt last verified: {when(chosenCandidate.lastVerifiedAt ?? chosenCandidate.latestVerifiedAt)}</div>
          </dl>
          <p className="mt-3 text-[11px] text-amber-200">This receipt does not prove the same physical node. Confirm independently that this field node belongs to this owner. Any historical telemetry or an already assigned node blocks binding (409).</p>
          <div className="mt-3 flex gap-2">
            <button type="button" data-testid="button-confirm-binding" disabled={binding} onClick={() => void bindOwner()} className="rounded-lg bg-violet-400/20 border border-violet-400/40 px-3 py-2 text-xs text-violet-100 disabled:opacity-40">{binding ? "Binding…" : "Confirm owner binding"}</button>
            <button type="button" onClick={() => setConfirming(false)} disabled={binding} className="rounded-lg border border-white/20 px-3 py-2 text-xs text-slate-300 disabled:opacity-40">Cancel</button>
          </div>
        </div>}
        {bindingMessage && <p role="status" data-testid={`status-binding-${bindingMessage.kind}`} className={`mt-3 text-xs ${bindingMessage.kind === "success" ? "text-emerald-300" : "text-amber-300"}`}>{bindingMessage.text}</p>}
      </div>}
      {!adminReady && bindingMessage?.kind === "limited" && <p role="status" data-testid="status-binding-limited" className="px-6 py-3 text-xs text-amber-300">{bindingMessage.text}</p>}
      <div className="border-t border-white/10 px-4 sm:px-6 py-3 flex flex-wrap gap-x-5 gap-y-2 text-[10px] text-slate-500">
        <span className="inline-flex gap-1.5 items-center"><Clock3 className="w-3 h-3" /> Snapshot-based, not a live connection test</span>
        <span className="inline-flex gap-1.5 items-center"><CheckCircle2 className="w-3 h-3" /> Signed evidence only where verified</span>
        <span className="inline-flex gap-1.5 items-center"><ArrowUpRight className="w-3 h-3" /> Telemetry read-only; owner binding requires super-admin</span>
      </div>
    </section>
  );
}