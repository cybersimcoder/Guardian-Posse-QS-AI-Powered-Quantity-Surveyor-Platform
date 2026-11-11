import { useQuery } from "@tanstack/react-query";
import { Activity, Server, RefreshCw } from "lucide-react";
import { API_BASE, LOCAL_HUB_MODE } from "../lib/api";

type GetToken = () => Promise<string | null>;
type EdgeNode = {
  nodeId: string;
  label: string;
  lastSeen: string | null;
};

const EDGE_FRESHNESS_MS = 150_000;

async function fetchInfrastructure(getToken: GetToken): Promise<EdgeNode[]> {
  const token = await getToken();
  const response = await fetch(`${API_BASE}telemetry/nodes`, {
    credentials: "include",
    cache: "no-store",
    headers: token ? { Authorization: `Bearer ${token}` } : {},
  });
  if (!response.ok) throw new Error(`Hub/Edge status unavailable (HTTP ${response.status})`);
  const body: unknown = await response.json();
  if (!body || typeof body !== "object" || !Array.isArray((body as { nodes?: unknown }).nodes)) {
    throw new Error("Invalid Hub/Edge status response");
  }
  // The API also supplies a synthetic "hub-server" row. It proves only that
  // the responding API is up; never treat it as a discovered physical Mac.
  return (body as { nodes: unknown[] }).nodes.flatMap((value): EdgeNode[] => {
    if (!value || typeof value !== "object") return [];
    const node = value as Record<string, unknown>;
    if (node.role !== "edge" || typeof node.node_id !== "string"
      || !/^[A-Za-z0-9._:-]{2,128}$/.test(node.node_id)
      || typeof node.label !== "string"
      || (node.last_seen !== null && typeof node.last_seen !== "string")) return [];
    return [{ nodeId: node.node_id, label: node.label.slice(0, 100), lastSeen: node.last_seen }];
  });
}

export function HubEdgePresence({ getToken, enabled }: { getToken: GetToken; enabled: boolean }) {
  const { data, error, isLoading, refetch } = useQuery({
    queryKey: ["hub-edge-presence"],
    queryFn: () => fetchInfrastructure(getToken),
    enabled,
    refetchInterval: 30_000,
    retry: false,
  });
  const now = Date.now();
  return (
    <section aria-label="Hub and Edge presence" className="rounded-2xl border border-border/30 bg-card/20 p-5 sm:p-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 className="flex items-center gap-2 text-lg font-bold"><Server className="h-5 w-5 text-cyan-300" /> Hub &amp; Edge servers</h2>
          <p className="mt-1 max-w-xl text-xs text-muted-foreground">
            Operational checks only. Edge beacons use an API key, not the Pis' enrolled signing keys; neither a beacon nor an API response proves component health.
          </p>
        </div>
        <button type="button" onClick={() => void refetch()} aria-label="Refresh Hub and Edge status"
          className="rounded-lg border border-border/40 px-3 py-1.5 text-xs hover:bg-muted/20">
          <RefreshCw className="mr-1 inline h-3 w-3" /> Refresh
        </button>
      </div>
      {isLoading && <p className="mt-4 text-xs text-muted-foreground">Checking Hub and Edge reporting…</p>}
      {error && <p role="alert" className="mt-4 text-xs text-amber-300">
        Status unavailable: {error instanceof Error ? error.message : "Unknown error"}. No connection claim can be made.
      </p>}
      {!error && data && (
        <div className="mt-4 grid gap-3 sm:grid-cols-2">
          {LOCAL_HUB_MODE ? (
            <div className="rounded-xl border border-cyan-500/30 bg-cyan-500/5 p-4">
              <div className="font-semibold">This Mac Hub API</div>
              <div className="mt-1 text-xs text-cyan-300"><Activity className="mr-1 inline h-3 w-3" />Responding to this local session</div>
              <p className="mt-2 text-xs text-muted-foreground">This confirms the local Hub API answered; it does not verify every Hub service or attached device.</p>
            </div>
          ) : <div className="rounded-xl border border-border/30 p-4 text-xs text-muted-foreground">
            Mac Hub presence is not available from the hosted dashboard. Open Pi Fleet on the installed Mac Hub to check its local API.
          </div>}
          {data.map(node => {
            const seen = node.lastSeen ? Date.parse(node.lastSeen) : NaN;
            const recent = Number.isFinite(seen) && seen <= now && now - seen <= EDGE_FRESHNESS_MS;
            return (
              <div key={node.nodeId} data-testid={`edge-node-${node.nodeId}`} className="rounded-xl border border-border/30 p-4">
                <div className="font-semibold">{node.label}</div>
                <div className="mt-1 break-all font-mono text-xs text-muted-foreground">{node.nodeId}</div>
                <div className={`mt-2 text-xs ${recent ? "text-emerald-300" : "text-amber-300"}`}>
                  {recent ? "Recent authenticated Edge beacon" : "No recent Edge beacon"}
                </div>
                <p className="mt-1 text-xs text-muted-foreground">Last received: {Number.isFinite(seen) ? new Date(seen).toLocaleString() : "not observed"}</p>
              </div>
            );
          })}
          {data.length === 0 && <div className="rounded-xl border border-dashed border-border/30 p-4 text-xs text-muted-foreground">
            No Edge server beacons recorded by this API. Installing an Edge server alone does not make it appear here; it must report to this Hub.
          </div>}
        </div>
      )}
      <p className="mt-4 text-xs text-muted-foreground">
        Need an installer? <a href="/guardian-qs/kojie" className="font-semibold text-cyan-300 underline underline-offset-2">Open KojieHub’s Mac Hub and Mac Mini Edge install flows</a>.
        Point the Edge installer at the same Hub API shown in this dashboard.
      </p>
    </section>
  );
}