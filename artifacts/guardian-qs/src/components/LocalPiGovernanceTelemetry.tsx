import { useEffect, useState } from "react";
import { z } from "zod";
import { useAuth } from "@/lib/authContext";
import { apiHeaders, getApiBase } from "@/lib/api";

const timestamp = z.string().refine(value => Number.isFinite(Date.parse(value)), "Invalid source timestamp");
const event = z.object({
  sourceClass: z.string().max(128), recordId: z.string().max(256),
  recordedAt: timestamp, reportedAt: timestamp.optional(),
  trust: z.string().max(256),
  publicNodeId: z.string().max(256).optional(),
  scopedNodeId: z.string().max(256).optional(),
  nodeId: z.string().max(256).optional(),
  receiptHash: z.string().regex(/^[a-f0-9]{64}$/i).optional(),
});
const envelope = z.object({
  capturedAt: timestamp, freshnessSeconds: z.number().positive(),
  events: z.array(event).max(100),
  gaps: z.array(z.object({ sourceClass: z.string().max(128), detail: z.string().max(4000) })).max(100),
});
const piSources = new Set([
  "pi_crypto_receipt",
  "pi1_telemetry_incident",
  "pi1_nucleus_receipt",
  "pi2_signed_evidence",
  "pi2_campaign_authorization",
  "cyber_finding",
]);
type Snapshot = z.infer<typeof envelope>;

/** Historical governance records, never a substitute for fresh signed presence. */
export function LocalPiGovernanceTelemetry() {
  const { userId, isSignedIn, apiSessionStatus } = useAuth();
  const [snapshot, setSnapshot] = useState<{ owner: string; data: Snapshot } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [revision, setRevision] = useState(0);
  useEffect(() => {
    setSnapshot(null); setError(null);
    if (!userId || !isSignedIn || apiSessionStatus !== "ready") { setLoading(false); return; }
    let active = true;
    let current: AbortController | null = null;
    const owner = userId;
    async function read() {
      current?.abort();
      const controller = new AbortController(); current = controller;
      setLoading(true);
      try {
        const response = await fetch(`${getApiBase()}/api/telemetry/governance-chain/mine`, {
          headers: apiHeaders(), credentials: "include", cache: "no-store", signal: controller.signal,
        });
        if (!response.ok) throw new Error(`Pi governance request failed (HTTP ${response.status}). Check the local session, installed API and receipt database.`);
        const parsed = envelope.safeParse(await response.json());
        if (!parsed.success) throw new Error("Invalid Pi governance response; no records displayed.");
        if (!active || controller.signal.aborted) return;
        setSnapshot({ owner, data: parsed.data }); setError(null);
      } catch (failure) {
        if (!active || controller.signal.aborted) return;
        setSnapshot(null);
        setError(failure instanceof Error ? failure.message : "Pi governance request failed.");
      } finally { if (active && !controller.signal.aborted) setLoading(false); }
    }
    void read();
    const poll = window.setInterval(() => { void read(); }, 30_000);
    return () => { active = false; current?.abort(); window.clearInterval(poll); };
  }, [userId, isSignedIn, apiSessionStatus, revision]);
  const visible = snapshot && isSignedIn && apiSessionStatus === "ready" && snapshot.owner === userId ? snapshot.data : null;
  const records = visible?.events.filter(row => piSources.has(row.sourceClass)) ?? [];
  return <section aria-label="Pi governance telemetry" className="space-y-3 rounded-xl border border-white/15 bg-[#0A0F1E] p-4 text-white">
    <h2 className="text-xl font-bold">Pi governance telemetry</h2>
    <p className="text-sm text-slate-300">Owner-scoped Hub receipt history · refreshes every 30 seconds · separate from current fleet presence.</p>
    <code className="block break-all text-xs text-slate-400">{getApiBase()}/api/telemetry/governance-chain/mine</code>
    <button type="button" disabled={!userId || !isSignedIn || apiSessionStatus !== "ready" || loading}
      onClick={() => setRevision(value => value + 1)} className="rounded border border-white/30 px-3 py-2 disabled:opacity-50">Refresh Pi governance</button>
    {(!isSignedIn || !userId || apiSessionStatus !== "ready") && <p role="status">A verified local Hub session is required for Pi governance reads.</p>}
    {loading && !visible && <p role="status">Reading Hub-received Pi governance records…</p>}
    {error && <p role="alert" className="text-red-200">{error}</p>}
    {visible && <>
      <p>Snapshot: {new Date(visible.capturedAt).toLocaleString()} · {records.length} Pi-related records in the returned history window.</p>
      {records.length === 0 && <p>No Pi governance records are visible to this owner in the returned history window. This does not prove the Pis are off or authorize re-enrollment.</p>}
      <ul className="space-y-2">{records.map(row => <li key={`${row.sourceClass}:${row.recordId}`} className="rounded border border-white/15 p-3 text-sm">
        <p>{row.publicNodeId ?? row.nodeId ?? "Node association not provided"} · {row.sourceClass}</p>
        <p>Recorded: {new Date(row.recordedAt).toLocaleString()} · Source trust: {row.trust}</p>
        {row.receiptHash && <code className="block break-all text-xs">Receipt SHA-256: {row.receiptHash}</code>}
      </li>)}</ul>
      {visible.gaps.map((gap, index) => <p key={`${gap.sourceClass}:${index}`} className="text-xs text-amber-200">Source gap — {gap.sourceClass}: {gap.detail}</p>)}
    </>}
    <p className="text-xs text-slate-400">Historical receipts and campaign authorizations do not prove current Pi presence, execution, containment or compliance. No cloud/local ownership join is inferred.</p>
  </section>;
}
