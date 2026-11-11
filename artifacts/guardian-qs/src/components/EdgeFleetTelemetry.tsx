import { useEffect, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { z } from "zod";
import { useAuth } from "@/lib/authContext";
import { operatorAuthSource } from "@/lib/hub-operator-auth-source";
import { getApiBase } from "@/lib/api";
import { readHubOperatorJSON } from "@/lib/hub-operator-read";

const snapshotSchema = z.object({
  nodes: z.array(z.object({
    node_id: z.string().min(1),
    label: z.string().nullable().optional(),
    role: z.string().nullable().optional(),
    status: z.string().nullable().optional(),
    last_seen: z.string().nullable().optional(),
  })),
});
const FRESH_MS = 150_000;
export function fleetHeartbeatState(lastSeen: string | null | undefined, now: number) {
  const timestamp = lastSeen ? Date.parse(lastSeen) : NaN;
  if (!Number.isFinite(timestamp)) return "No valid heartbeat";
  if (timestamp > now) return "Clock mismatch · not live";
  return now - timestamp <= FRESH_MS ? "Recent heartbeat" : "Stale heartbeat";
}

export function EdgeFleetTelemetry() {
  const auth = useAuth();
  const base = getApiBase();
  const source = operatorAuthSource(auth);
  const ready = auth.isLoaded && auth.isSignedIn && auth.apiSessionStatus === "ready" && !!auth.userId;
  const [clock, setClock] = useState(Date.now);
  useEffect(() => { const timer = setInterval(() => setClock(Date.now()), 10_000); return () => clearInterval(timer); }, []);
  const now = Math.max(clock, Date.now());
  const query = useQuery({
    queryKey: ["edge-control-fleet", base, source, auth.userId ?? "", ready],
    enabled: ready, retry: false, staleTime: 0, refetchInterval: 15_000,
    queryFn: async ({ signal }) => snapshotSchema.parse(await readHubOperatorJSON(
      base, "/telemetry/nodes", auth.getApiToken, signal, false, source === "platform" ? "omit" : "include")),
  });
  // Never display a previous identity's rows, or retained rows after denial/error.
  // The legacy endpoint injects hub-server for the API process itself. It is
  // never a device observation, even when this UI is running on the native Hub.
  const nodes = ready && !query.isError ? query.data?.nodes.filter(node => node.node_id !== "hub-server") : undefined;
  const updated = query.dataUpdatedAt;
  const stale = query.fetchStatus === "paused" || !updated || now < updated || now - updated > 45_000;
  const recent = nodes?.filter(node => fleetHeartbeatState(node.last_seen, now) === "Recent heartbeat").length ?? 0;
  return <section className="space-y-4 rounded-xl border border-cyan-900/60 bg-card p-5" aria-labelledby="edge-fleet-title">
    <div className="flex flex-wrap items-start justify-between gap-3">
      <div><h2 id="edge-fleet-title" className="text-lg font-semibold">Reported fleet telemetry</h2>
        <p className="text-xs text-muted-foreground">Authorized API view · automatic refresh every 15 seconds</p></div>
      <button type="button" disabled={!ready || query.isFetching} onClick={() => void query.refetch()} className="min-h-10 rounded border border-border px-3 text-sm disabled:opacity-40">Refresh fleet</button>
    </div>
    {ready && !query.isError && query.data && <p className="text-xs text-muted-foreground">
      API-host self-status is excluded from field-device counts. Only returned device records are listed below.
    </p>}
    {!ready ? <p role="status" className="text-sm text-muted-foreground">
      {!auth.isLoaded || auth.apiSessionStatus === "loading" ? "Checking the API session."
        : !auth.isSignedIn ? "Sign in to read fleet telemetry." : "Restore the API session to read fleet telemetry. No retained data is displayed."}
    </p> : query.isError ? <p role="alert" className="text-sm text-amber-400">
      Fleet read failed: {query.error instanceof Error ? query.error.message : "unknown error"}. No cached nodes are displayed.
    </p> : !nodes ? <p role="status" className="text-sm">Loading reported nodes…</p> : <>
      <p className="text-sm" data-testid="fleet-observation-summary">
        <strong>{nodes.length}</strong> reported nodes · {stale ? "Heartbeat freshness withheld for this retained read" : <><strong>{recent}</strong> with a recent heartbeat</>}
        {" · "}<span>{stale ? "Read is stale or paused · not live" : query.isFetching ? "Refreshing" : "Recent API read"}</span>
      </p>
      <p className="text-xs text-muted-foreground">Last successful read: {updated ? new Date(updated).toLocaleString() : "none"}</p>
      {!nodes.length ? <p className="rounded border border-border p-3 text-sm">
        The fleet read succeeded, but no nodes were returned for this API view. Check enrollment and publisher delivery in Pi fleet details.
      </p> : <div className="overflow-x-auto">
        <table className="w-full text-left text-sm"><thead><tr className="border-b border-border">
          <th className="p-2">Reported node</th><th className="p-2">Role</th><th className="p-2">API status</th><th className="p-2">Heartbeat</th><th className="p-2">Last seen</th>
        </tr></thead><tbody>{nodes.slice(0, 100).map(node => <tr className="border-b border-border" key={node.node_id}>
          <td className="p-2"><strong>{node.label || node.node_id}</strong><span className="block text-xs text-muted-foreground">{node.node_id}</span></td>
          <td className="p-2">{node.role || "Not reported"}</td>
          <td className="p-2">{node.status || "Not reported"}</td>
          <td className="p-2">{stale ? "Retained observation · not live" : fleetHeartbeatState(node.last_seen, now)}</td>
          <td className="p-2">{node.last_seen && Number.isFinite(Date.parse(node.last_seen)) ? new Date(node.last_seen).toLocaleString() : "Not reported"}</td>
        </tr>)}</tbody></table>
        {nodes.length > 100 && <p className="text-xs text-muted-foreground">Showing the first 100 returned nodes. Open Pi fleet details for the operational view.</p>}
      </div>}
    </>}
    <p className="text-xs text-muted-foreground">
      These are API-reported operational heartbeats, not independently verified Mac identity, signed Nucleus compression receipts,
      completed commands or production acceptance. A cloud API host must not be substituted for the installed Mac.
    </p>
  </section>;
}
