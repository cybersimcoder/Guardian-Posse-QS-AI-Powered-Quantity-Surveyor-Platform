import { useEffect, useState } from "react";
import { Activity, AlertTriangle, Clock3, Cpu, Fingerprint, Radio, ShieldCheck } from "lucide-react";
import { effectiveSignedStatus, hasSignedEvidence, signedPayloadFacts, type SignedFleet, type SignedFleetNode } from "./signedFleet";

function ago(value: string | null, now: number): string {
  if (!value) return "No verified receipt yet";
  const elapsed = Math.max(0, Math.floor((now - Date.parse(value)) / 1000));
  if (elapsed < 60) return `${elapsed}s ago`;
  if (elapsed < 3600) return `${Math.floor(elapsed / 60)}m ago`;
  return `${Math.floor(elapsed / 3600)}h ago`;
}

function ReceiptNode({ node, fleet, now }: { node: SignedFleetNode; fleet: SignedFleet; now: number }) {
  const status = effectiveSignedStatus(node, fleet.freshnessSeconds, now, fleet.capturedAt);
  const facts = signedPayloadFacts(node.payload);
  const color = status === "online" ? "text-emerald-300 border-emerald-500/30 bg-emerald-500/10"
    : status === "stale" ? "text-amber-300 border-amber-500/30 bg-amber-500/10"
      : "text-cyan-300 border-cyan-500/30 bg-cyan-500/10";
  return (
    <article data-testid={`card-signed-node-${node.nodeId}`} className="rounded-2xl border border-border/30 bg-card/40 p-5 sm:p-6">
      <div className="flex flex-wrap items-start gap-4">
        <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border border-primary/25 bg-primary/10 text-primary"><Cpu className="h-5 w-5" aria-hidden="true" /></div>
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2">
            <h3 data-testid={`text-node-id-${node.nodeId}`} className="break-all font-mono text-sm font-bold">{node.nodeId}</h3>
            <span data-testid={`status-node-${node.nodeId}`} className={`rounded-full border px-2.5 py-1 text-[10px] font-bold uppercase tracking-wide ${color}`}>{status}</span>
          </div>
          <div className="mt-1 flex flex-wrap gap-x-3 gap-y-1 text-xs text-muted-foreground">
            <span data-testid={`text-role-${node.nodeId}`}>Role: {node.role || "Unspecified"}</span>
            <span>Verified: {ago(node.lastVerifiedAt, now)}</span>
          </div>
        </div>
      </div>
      <div className="mt-5 grid gap-3 border-t border-border/25 pt-4 sm:grid-cols-2">
        <div className="min-w-0">
          <div className="flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-widest text-muted-foreground"><Fingerprint className="h-3 w-3" /> Enrolled key</div>
          <code data-testid={`text-key-${node.nodeId}`} className="mt-1 block break-all text-xs text-cyan-300">{node.keyId || "Key ID not returned"}</code>
        </div>
        <div className="min-w-0">
          <div className="flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-widest text-muted-foreground"><Clock3 className="h-3 w-3" /> Last received</div>
          <span className="mt-1 block text-xs">{ago(node.lastReceivedAt, now)}</span>
        </div>
      </div>
      {node.receiptHash && node.lastVerifiedAt ? (
        <div className="mt-4 rounded-xl border border-border/20 bg-muted/10 p-3">
          <div className="flex flex-wrap items-center justify-between gap-2 text-[10px] font-bold uppercase tracking-widest text-muted-foreground"><span>Latest verified receipt</span><span>Epoch {node.epochSeq ?? "not reported"}</span></div>
          <code data-testid={`text-receipt-${node.nodeId}`} className="mt-2 block break-all text-xs text-foreground/80">{node.receiptHash}</code>
          <time className="mt-1 block text-[11px] text-muted-foreground" dateTime={node.lastVerifiedAt}>{new Date(node.lastVerifiedAt).toLocaleString()}</time>
        </div>
      ) : <p className="mt-4 text-xs text-muted-foreground">Signing key enrolled; waiting for the first verified receipt.</p>}
      {facts.length > 0 && (
        <div className="mt-4">
          <div className="mb-2 flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-widest text-muted-foreground"><Activity className="h-3 w-3" /> Signed payload</div>
          <p className="mb-2 text-[11px] text-muted-foreground">These are Pi-reported, signature-bound claims—not independent router, AP, or network traffic measurements.</p>
          <dl className="grid grid-cols-2 gap-2 sm:grid-cols-3">
            {facts.map(fact => <div key={fact.label} className="min-w-0 rounded-lg bg-muted/15 px-3 py-2"><dt className="text-[10px] capitalize text-muted-foreground">{fact.label}</dt><dd className="mt-0.5 break-words font-mono text-xs">{fact.value}</dd></div>)}
          </dl>
        </div>
      )}
    </article>
  );
}

export function SignedFleetView({ fleet, loading, error, onRetry }: { fleet?: SignedFleet; loading: boolean; error: Error | null; onRetry: () => void }) {
  const [now, setNow] = useState(Date.now);
  useEffect(() => {
    const tick = () => setNow(Date.now());
    tick();
    const interval = window.setInterval(tick, 1000);
    return () => window.clearInterval(interval);
  }, []);
  const nodes = fleet?.nodes.filter(hasSignedEvidence) ?? [];
  const online = fleet ? nodes.filter(node => effectiveSignedStatus(node, fleet.freshnessSeconds, now, fleet.capturedAt) === "online").length : null;
  const recent = fleet ? [...nodes].filter(node => node.receiptHash && node.lastVerifiedAt)
    .sort((a, b) => Date.parse(b.lastVerifiedAt!) - Date.parse(a.lastVerifiedAt!)).slice(0, 6) : [];

  return (
    <section aria-label="Signed fleet telemetry" className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div><div className="mb-2 flex items-center gap-2 font-mono text-[10px] font-bold uppercase tracking-[0.18em] text-cyan-300"><Radio className="h-3.5 w-3.5" /> Verified telemetry</div>
          <h2 className="text-xl font-bold tracking-tight sm:text-2xl">Signed node roster</h2>
          <p className="mt-1 max-w-xl text-sm text-muted-foreground">Only enrolled signing keys or verified receipts appear here. Presence is derived from the latest verified receipt, not a ping or registry heartbeat.</p>
        </div>
        {fleet && !error && <div data-testid="status-fleet-summary" className="rounded-xl border border-border/30 bg-muted/10 px-4 py-3 font-mono text-sm"><strong className="text-emerald-300">{online}</strong> online <span className="text-muted-foreground">/ {nodes.length} signed</span></div>}
      </div>
      {loading && !fleet && <div data-testid="status-fleet-loading" className="grid gap-3 sm:grid-cols-2"><div className="h-48 animate-pulse rounded-2xl bg-muted/20" /><div className="h-48 animate-pulse rounded-2xl bg-muted/20" /></div>}
      {error && <div role="alert" data-testid="status-fleet-error" className="flex flex-wrap items-center gap-3 rounded-xl border border-amber-500/30 bg-amber-500/10 p-4 text-sm text-amber-200"><AlertTriangle className="h-5 w-5 shrink-0" /><span className="flex-1">Signed telemetry is unavailable: {error.message}. Current fleet state is unknown; no offline or zero-node claim is made.</span><button data-testid="button-retry-signed-fleet" onClick={onRetry} className="rounded-lg border border-amber-500/40 px-3 py-1.5 font-semibold hover:bg-amber-500/10">Retry</button></div>}
      {!loading && !error && fleet && nodes.length === 0 && <div data-testid="status-fleet-empty" className="rounded-2xl border border-dashed border-border/40 bg-muted/10 px-6 py-12 text-center"><ShieldCheck className="mx-auto mb-3 h-8 w-8 text-cyan-300" /><h3 className="font-semibold">No signed nodes observed yet</h3><p className="mx-auto mt-2 max-w-md text-sm text-muted-foreground">Enroll a signing key with the issuing API and send a verified receipt. Manual registry records do not count as signed presence.</p></div>}
      {!error && fleet && nodes.length > 0 && <div className="grid gap-4 lg:grid-cols-2">{nodes.map(node => <ReceiptNode key={node.nodeId} node={node} fleet={fleet} now={now} />)}</div>}
      {!error && fleet && recent.length > 0 && <div className="rounded-2xl border border-border/30 bg-card/30 p-5 sm:p-6">
        <div className="flex flex-wrap items-baseline justify-between gap-2"><h3 className="font-semibold">Recent receipt activity</h3><span className="text-xs text-muted-foreground">Latest verified receipt per node</span></div>
        <ol className="mt-4 divide-y divide-border/20">
          {recent.map(node => <li key={node.nodeId} data-testid={`row-receipt-${node.nodeId}`} className="flex flex-wrap items-center gap-x-4 gap-y-1 py-3 text-xs"><span className="min-w-0 flex-1 break-all font-mono font-semibold">{node.nodeId}</span><span className="text-muted-foreground">Epoch {node.epochSeq ?? "—"}</span><time dateTime={node.lastVerifiedAt!} className="text-muted-foreground">{ago(node.lastVerifiedAt, now)}</time><code className="w-full break-all text-[10px] text-cyan-300 sm:w-auto sm:max-w-[40%] sm:truncate" title={node.receiptHash!}>{node.receiptHash}</code></li>)}
        </ol>
      </div>}
      {fleet && !error && <p data-testid="text-fleet-captured-at" className="font-mono text-[10px] text-muted-foreground">Snapshot {new Date(fleet.capturedAt).toLocaleString()} · {fleet.freshnessSeconds}s verification window · refreshed every 30s</p>}
    </section>
  );
}