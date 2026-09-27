import { useCallback, useEffect, useRef, useState } from "react";
import { Activity, ArrowUpRight, CheckCircle2, Clock3, HardDrive, Radio, RefreshCw, ShieldCheck, ShieldQuestion } from "lucide-react";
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
  heartbeatStatus: "recent" | "stale" | "never";
  latestReceipt: FieldReceipt | null;
};
type FieldSnapshot = { ok: boolean; capturedAt: string; freshnessSeconds: number; nodes: FieldNode[]; totalNodes?: number; truncated?: boolean };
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
  return v.ok === true && validTime(v.capturedAt) &&
    typeof v.freshnessSeconds === "number" && v.freshnessSeconds > 0 &&
    (v.totalNodes === undefined || (Number.isInteger(v.totalNodes) && v.totalNodes >= 0)) &&
    (v.truncated === undefined || typeof v.truncated === "boolean") &&
    Array.isArray(v.nodes) && v.nodes.every(n => n && typeof n.nodeId === "string" &&
      typeof n.nodeLabel === "string" && typeof n.active === "boolean" &&
      ["recent", "stale", "never"].includes(n.heartbeatStatus) &&
      (n.latestReceipt == null || (typeof n.latestReceipt.receiptId === "string" &&
        ["verified", "failed", "unknown"].includes(n.latestReceipt.verification))));
}

async function read<T>(path: string, validate: (v: unknown) => v is T, signal: AbortSignal): Promise<ReadState<T>> {
  try {
    const response = await fetch(`${getApiBase()}${path}`, { credentials: "include", headers: apiHeaders(), signal });
    if (response.status === 403) return { kind: "limited", data: null };
    if (!response.ok) throw new Error(`HTTP ${response.status}`);
    const data: unknown = await response.json();
    if (!validate(data)) throw new Error("Unexpected response");
    return { kind: "ready", data };
  } catch (error) {
    return { kind: "error", data: null, message: error instanceof Error ? error.message : "Request failed" };
  }
}

const skeleton = <div className="space-y-3 animate-pulse" aria-label="Loading activity"><div className="h-12 rounded-lg bg-slate-700/40" /><div className="h-12 rounded-lg bg-slate-700/25" /></div>;

export function HubEdgeActivity({ enabled }: { enabled: boolean }) {
  const [mine, setMine] = useState<ReadState<MineSnapshot>>({ kind: "loading", data: null });
  const [field, setField] = useState<ReadState<FieldSnapshot>>({ kind: "loading", data: null });
  const [now, setNow] = useState(() => Date.now());
  const request = useRef<AbortController | null>(null);
  const refresh = useCallback(async () => {
    if (!enabled) return;
    request.current?.abort();
    const controller = new AbortController();
    request.current = controller;
    const [mineResult, fieldResult] = await Promise.all([
      read("/api/telemetry/signed-fleet/mine", isMine, controller.signal),
      read("/api/nucleus/field/telemetry-summary", isField, controller.signal),
    ]);
    if (controller.signal.aborted) return;
    setMine(mineResult);
    setField(fieldResult);
    setNow(Date.now());
  }, [enabled]);
  useEffect(() => {
    if (!enabled) {
      request.current?.abort();
      setMine({ kind: "loading", data: null });
      setField({ kind: "loading", data: null });
      return;
    }
    void refresh();
    const poll = window.setInterval(() => { void refresh(); }, 30_000);
    const clock = window.setInterval(() => setNow(Date.now()), 5_000);
    return () => { request.current?.abort(); window.clearInterval(poll); window.clearInterval(clock); };
  }, [enabled, refresh]);
  const mineCurrent = mine.kind === "ready" && !!mine.data && current(mine.data.capturedAt, mine.data.freshnessSeconds, now);
  const fieldCurrent = field.kind === "ready" && !!field.data && current(field.data.capturedAt, field.data.freshnessSeconds, now);
  const online = mineCurrent ? mine.data!.nodes.filter(n => n.status === "online" && current(n.lastVerifiedAt, mine.data!.freshnessSeconds, now)).length : null;

  return (
    <section className="rounded-xl border border-sky-400/25 bg-[#0D1627] overflow-hidden" data-testid="section-hub-edge-activity">
      <div className="px-4 sm:px-6 py-5 border-b border-white/10 bg-gradient-to-r from-sky-400/[0.07] via-transparent to-violet-400/[0.05] flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <div className="flex items-center gap-2 text-[10px] uppercase tracking-[0.18em] text-sky-300 font-semibold"><Activity className="w-3.5 h-3.5" /> Hub + Edge activity <span className="text-slate-500 font-normal tracking-normal normal-case">/ read only</span></div>
          <h2 className="mt-2 text-lg font-semibold tracking-tight text-slate-100">What the fleet has reported</h2>
          <p className="text-[11px] leading-relaxed text-slate-400 mt-1 max-w-2xl">Signed telemetry presence for your nodes, with a separate admin-only field overview. This does not measure physical connection or codec health.</p>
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
            <div><p className="text-[10px] uppercase tracking-[0.15em] text-violet-300">02 / Global super-admin overview</p><h3 className="mt-1 text-sm font-semibold text-slate-100">Nucleus field summary</h3></div>
            <span data-testid="status-field-summary" className={`text-[11px] rounded-full border px-2.5 py-1 ${fieldCurrent ? "border-violet-400/25 text-violet-200 bg-violet-400/10" : "border-amber-400/25 text-amber-300 bg-amber-400/10"}`}>{fieldCurrent ? "Current snapshot" : field.kind === "limited" ? "Access limited" : "Status unknown"}</span>
          </div>
          {field.kind === "loading" && enabled ? skeleton :
            field.kind === "limited" ? <div data-testid="status-field-limited" className="rounded-lg border border-dashed border-amber-400/25 p-5"><ShieldQuestion className="w-5 h-5 text-amber-300 mb-2" /><p className="text-xs text-slate-200">Operator / super-admin access required</p><p className="mt-1 text-[11px] text-slate-400">The global field summary is restricted. This is not an empty fleet.</p></div> :
            field.kind === "error" ? <p data-testid="status-field-error" role="alert" className="text-xs text-amber-300">Field activity unknown · {field.message}. Try refreshing.</p> :
            !fieldCurrent ? <p data-testid="status-field-stale" className="text-xs text-amber-300">Field snapshot is stale. Heartbeats and receipt checks are unknown.</p> :
            <div>
            <p data-testid="text-field-coverage" className="mb-3 text-[11px] text-slate-400">Coverage: {field.data!.nodes.length} shown{field.data!.totalNodes !== undefined ? ` of ${field.data!.totalNodes} total` : " · total not provided"}{field.data!.truncated ? " · response truncated" : ""}</p>
            {field.data!.nodes.length === 0 ? <div data-testid="status-field-empty" className="rounded-lg border border-dashed border-white/15 p-5 text-center"><HardDrive className="w-5 h-5 text-slate-500 mx-auto mb-2" /><p className="text-xs text-slate-200">No field nodes returned in this snapshot</p><p className="text-[11px] text-slate-500 mt-1">No receipt or heartbeat activity to display.</p></div> :
            <div className="space-y-2">{field.data!.nodes.map((node, i) => {
              const heartbeat = node.heartbeatStatus === "recent" && current(node.lastHeartbeatAt, field.data!.freshnessSeconds, now) ? "Recent heartbeat" : node.heartbeatStatus === "never" ? "No heartbeat yet" : "Heartbeat stale or unknown";
              const receipt = node.latestReceipt;
              return <div key={`${node.nodeId}-${i}`} data-testid={`card-field-node-${i}`} className="rounded-lg border border-white/10 bg-[#101D2F] p-3.5">
                <div className="flex flex-wrap justify-between items-start gap-2"><div><p className="text-xs text-slate-100 font-medium">{node.nodeLabel || node.nodeId}</p><p className="text-[10px] text-slate-500 mt-0.5 break-all">{node.nodeId} · {node.mode || "mode unknown"} · {node.active ? "active flag set" : "inactive flag set"}</p></div><span data-testid={`status-field-heartbeat-${i}`} className={`text-[10px] ${heartbeat === "Recent heartbeat" ? "text-emerald-300" : "text-amber-300"}`}>{heartbeat}</span></div>
                <div className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-[11px] text-slate-400"><span>Heartbeat <span className="text-slate-200">{when(node.lastHeartbeatAt)}</span></span><span>Last receipt <span className="text-slate-200">{when(node.lastReceiptAt)}</span></span></div>
                {receipt ? <div className="mt-3 pt-3 border-t border-white/10 text-[11px]">
                  <div className="flex flex-wrap justify-between gap-2"><span className="text-violet-200 flex items-center gap-1"><ShieldCheck className="w-3 h-3" /> Latest receipt · {receipt.type} #{receipt.sequence}</span><span className="text-slate-500">{when(receipt.eventTs)}</span></div>
                  <p className="mt-1 text-slate-500 break-all">ID {receipt.receiptId} · original {typeof receipt.originalBytes === "number" ? `${receipt.originalBytes.toLocaleString()} bytes` : "size unknown"}</p>
                  <div className="mt-2 grid grid-cols-1 sm:grid-cols-2 gap-1.5 text-slate-400">
                    <span data-testid={`status-field-verification-${i}`}>Hub re-verification (Ed25519 + Hub HMAC): <strong className={receipt.verification === "verified" ? "text-emerald-300" : receipt.verification === "failed" ? "text-red-300" : "text-amber-300"}>{receipt.verification}</strong></span>
                    <span data-testid={`status-field-decode-${i}`}>Node-reported decode result: <strong className={receipt.failedBlocksCount === 0 ? "text-emerald-300" : receipt.failedBlocksCount != null && receipt.failedBlocksCount > 0 ? "text-red-300" : "text-amber-300"}>{receipt.failedBlocksCount === 0 ? "No failed blocks reported" : receipt.failedBlocksCount != null && receipt.failedBlocksCount > 0 ? `${receipt.failedBlocksCount} failed blocks` : "Unknown"}</strong></span>
                    <span>Edge CRTA head: <span title={receipt.chainHead ?? undefined} className="text-slate-200 break-all">{hash(receipt.chainHead)}</span></span>
                    <span>Hub chain tag: <span title={receipt.hubChainTag ?? undefined} className="text-slate-200 break-all">{hash(receipt.hubChainTag)}</span></span>
                    <span>Node-reported chain result: <span className="text-slate-200">{receipt.chainValid === true ? "Valid" : receipt.chainValid === false ? "Invalid" : "Unknown"}</span></span>
                    <span data-testid={`text-field-compression-${i}`}>Node-reported ratio (signed receipt): <span className="text-slate-200">{receipt.verification === "verified" && typeof receipt.compressionRatio === "number" && Number.isFinite(receipt.compressionRatio) && receipt.compressionRatio > 0 ? `${receipt.compressionRatio.toFixed(2)}×` : "Not available"}</span></span>
                  </div>
                </div> : <p className="mt-3 pt-3 border-t border-white/10 text-[11px] text-slate-500">No receipt reported. Verification, decode and compression unknown.</p>}
              </div>;
            })}</div>}</div>}
          <p className="mt-4 text-[10px] leading-relaxed text-slate-500">Source: global super-admin-only Nucleus field telemetry · captured {fieldCurrent ? when(field.data?.capturedAt) : "unknown"}. Separate scope from your signed fleet; nodes are not matched by ID. The node-reported ratio uses original bytes divided by nibble-packed bytes, not measured transmitted bytes or fleet savings. Node-reported decode and chain results are distinct from Hub cryptographic re-verification.</p>
        </div>
      </div>
      <div className="border-t border-white/10 px-4 sm:px-6 py-3 flex flex-wrap gap-x-5 gap-y-2 text-[10px] text-slate-500">
        <span className="inline-flex gap-1.5 items-center"><Clock3 className="w-3 h-3" /> Snapshot-based, not a live connection test</span>
        <span className="inline-flex gap-1.5 items-center"><CheckCircle2 className="w-3 h-3" /> Signed evidence only where verified</span>
        <span className="inline-flex gap-1.5 items-center"><ArrowUpRight className="w-3 h-3" /> Read-only; no device actions</span>
      </div>
    </section>
  );
}