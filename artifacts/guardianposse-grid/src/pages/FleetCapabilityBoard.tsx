import { useEffect, useRef, useState, type FormEvent } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { AlertTriangle, ArrowRight, Clock3, Layers3, Plus, RefreshCw, ShieldCheck } from "lucide-react";
import { effectiveSignedStatus, type SignedFleet, type SignedFleetNode } from "./signedFleet";
import { clearOtherGovernanceOwners, fetchGovernanceChain, governanceQueryKey, type GovernanceEvent } from "./governanceChain";
import { clearOtherPcmCyberOwners, fetchPcmCyberActions, pcmCyberActionsQueryKey } from "./pcmCyberActions";
import {
  clearOtherFleetCapabilityOwners, fetchFleetCapabilities, fleetCapabilityQueryKey,
  FleetRevisionConflict, PRODUCT_IDS, putFleetCapability, validNodeId,
  type CapabilityDraft, type FleetCapabilities, type FleetCapabilityNode,
} from "./fleetCapabilityApi";

type Entry = { id: string; config?: FleetCapabilityNode; signed?: SignedFleetNode };
export function fleetBoardEntries(config: FleetCapabilities, signed: SignedFleet | undefined): Entry[] {
  const entries = new Map<string, Entry>();
  for (const node of signed?.nodes ?? []) entries.set(node.nodeId, { id: node.nodeId, signed: node });
  for (const node of config.nodes) entries.set(node.nodeId, { ...entries.get(node.nodeId), id: node.nodeId, config: node });
  return [...entries.values()].sort((a, b) => a.id.localeCompare(b.id, undefined, { numeric: true }));
}

/** Only the verified crypto packet's public identity joins the signed roster. Pi2 evidence has no verified key linkage. */
export function nodeLinkedEvents(events: GovernanceEvent[], signed?: SignedFleetNode): GovernanceEvent[] {
  if (!signed?.keyId || !signed.nodeId) return [];
  return events.filter(event => event.sourceClass === "pi_crypto_receipt"
    && event.trust === "accepted_crypto_verified"
    && event.publicNodeId === signed.nodeId && event.publicKeyId === signed.keyId);
}

/** Campaign-bound Pi2 signature establishes a historical owner/node receipt, not a signed heartbeat or hardware key. */
export function pi2EvidenceForNode(events: GovernanceEvent[], entry: Entry): GovernanceEvent[] {
  if (!entry.config?.productIds.includes("pen-testing-pi")) return [];
  return events.filter(event => event.sourceClass === "pi2_signed_evidence"
    && event.trust === "verified_signed_owner_bound_evidence"
    && event.nodeId === entry.id
    && !!event.campaignId && !!event.receiptHash)
    .sort((a, b) => Date.parse(b.recordedAt) - Date.parse(a.recordedAt));
}

const blank = (): CapabilityDraft => ({ label: "", role: "", productIds: [], expectedRevision: 0, retired: false });
const stamp = (value: string | null | undefined) => value ? new Date(value).toLocaleString() : "Not observed";

export function FleetCapabilityBoard({ getToken, enabled, ownerSubject, signedFleet }: {
  getToken: () => Promise<string | null>;
  enabled: boolean;
  ownerSubject: string | null;
  signedFleet?: SignedFleet;
}) {
  const client = useQueryClient();
  const owner = enabled ? ownerSubject : null;
  const [view, setView] = useState("all");
  const [editing, setEditing] = useState<string | null>(null);
  const [draft, setDraft] = useState<CapabilityDraft>(blank);
  const [newId, setNewId] = useState("");
  const [message, setMessage] = useState<string | null>(null);
  const [conflict, setConflict] = useState(false);
  const ownerRef = useRef(owner);
  ownerRef.current = owner;
  const key = fleetCapabilityQueryKey(owner ?? "no-owner");
  useEffect(() => {
    clearOtherFleetCapabilityOwners(client, owner);
    clearOtherGovernanceOwners(client, owner);
    clearOtherPcmCyberOwners(client, owner);
    if (!owner) { setEditing(null); setView("all"); setMessage(null); }
  }, [client, owner]);

  const capabilities = useQuery({
    queryKey: key, queryFn: () => fetchFleetCapabilities(getToken),
    enabled: enabled && !!owner, refetchInterval: 30_000, retry: false,
  });
  const chain = useQuery({
    queryKey: governanceQueryKey(owner ?? "no-owner"), queryFn: () => fetchGovernanceChain(getToken),
    enabled: enabled && !!owner, refetchInterval: 30_000, retry: false,
  });
  const pcm = useQuery({
    queryKey: pcmCyberActionsQueryKey(owner ?? "no-owner"), queryFn: () => fetchPcmCyberActions(getToken),
    enabled: enabled && !!owner, refetchInterval: 30_000, retry: false,
  });
  const save = useMutation({
    mutationFn: ({ id, value }: { id: string; value: CapabilityDraft; owner: string }) => putFleetCapability(id, value, getToken),
    onSuccess: async (_node, variables) => {
      if (variables.owner !== ownerRef.current) return;
      setEditing(null); setMessage("Configuration recorded. This does not provision or activate a product.");
      setConflict(false);
      await client.invalidateQueries({ queryKey: key });
    },
    onError: async (error, variables) => {
      if (variables.owner !== ownerRef.current) return;
      if (error instanceof FleetRevisionConflict) {
        setConflict(true);
        await client.invalidateQueries({ queryKey: key });
      }
      setMessage(error instanceof Error ? error.message : "Configuration not saved");
    },
  });
  function start(id: string, node?: FleetCapabilityNode) {
    setEditing(id); setNewId(id);
    setDraft(node ? { label: node.label, role: node.role, productIds: [...node.productIds], expectedRevision: node.revision, retired: node.retired } : blank());
    setMessage(null); setConflict(false);
  }
  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!owner) return;
    if (!validNodeId(newId)) { setMessage("Node ID must be 2–128 characters: letters, digits, dot, underscore, colon or hyphen."); return; }
    if (editing !== "__new__" && newId !== editing) { setMessage("Node ID cannot be changed in a revision."); return; }
    if (!draft.label.trim() || !draft.role.trim()) { setMessage("Label and role are required."); return; }
    setMessage(null);
    save.mutate({ id: newId, value: draft, owner });
  }
  const data = capabilities.data;
  const entries = data ? fleetBoardEntries(data, signedFleet) : [];
  const visible = view === "all" ? entries : entries.filter(entry => entry.id === view);
  const active = data?.nodes.filter(node => !node.retired) ?? [];
  const signedUnknown = !signedFleet;
  const chainReady = !!chain.data && !chain.error && !chain.isPending;
  const chainGapped = chainReady && chain.data.gaps.length > 0;
  const penEvidence = chainReady ? entries.flatMap(entry => pi2EvidenceForNode(chain.data.events, entry)) : [];
  const governorEvidence = chainReady ? chain.data.events.filter(event =>
    event.sourceClass === "governor_receipt" && !!event.projectId && !!event.receiptHash)
    .sort((a, b) => Date.parse(b.recordedAt) - Date.parse(a.recordedAt)) : [];
  return (
    <section data-testid="fleet-capability-board" className="rounded-2xl border border-cyan-400/20 bg-card/30 p-4 sm:p-6">
      <header className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <div className="mb-2 flex items-center gap-2 font-mono text-[10px] font-bold uppercase tracking-[0.18em] text-cyan-300"><Layers3 className="h-4 w-4" /> GP Grid / Product governance</div>
          <h2 className="text-xl font-bold tracking-tight sm:text-2xl">Capability by node</h2>
          <p className="mt-2 max-w-2xl text-sm text-muted-foreground">An owner-maintained product map for Pi1 through PiN. Configuration is intent, not a license, installation, activation, or proof of operation. Sources poll every 30 seconds; this is near-real-time polling, not live push.</p>
        </div>
        <button data-testid="button-refresh-capabilities" type="button" onClick={() => { void capabilities.refetch(); void chain.refetch(); void pcm.refetch(); }}
          className="flex items-center gap-2 rounded-lg border border-border/40 px-3 py-2 text-xs hover:bg-muted/20"><RefreshCw className="h-3.5 w-3.5" /> Refresh sources</button>
      </header>

      {!enabled || !owner ? <p className="mt-5 rounded-xl border border-border/40 p-4 text-sm text-muted-foreground">Sign in to view owner-scoped capability records.</p> : null}
      {enabled && owner && capabilities.isLoading && <div data-testid="status-capabilities-loading" className="mt-6 space-y-3" aria-label="Loading capabilities"><div className="h-14 animate-pulse rounded-xl bg-muted/20" /><div className="h-32 animate-pulse rounded-xl bg-muted/20" /></div>}
      {enabled && owner && capabilities.error && <div role="alert" data-testid="status-capabilities-error" className="mt-5 flex flex-wrap items-center gap-3 rounded-xl border border-amber-500/30 bg-amber-500/10 p-4 text-sm text-amber-200">
        <AlertTriangle className="h-4 w-4" /><span className="flex-1">Capability configuration unavailable: {capabilities.error.message}. Counts and assignments are unknown.</span>
        <button type="button" data-testid="button-retry-capabilities" onClick={() => void capabilities.refetch()} className="rounded-lg border border-amber-500/40 px-3 py-1.5">Retry</button>
      </div>}
      {data && !capabilities.error && <div className="mt-6 space-y-6">
        <div className="flex flex-wrap items-center gap-3 border-b border-border/30 pb-5">
          <label htmlFor="capability-view" className="font-mono text-[11px] uppercase tracking-wider text-muted-foreground">Scope</label>
          <select id="capability-view" data-testid="select-capability-view" value={view} onChange={event => setView(event.target.value)}
            className="min-w-48 max-w-full rounded-lg border border-border/40 bg-background px-3 py-2 text-sm">
            <option value="all">Entire fleet · {entries.length} nodes</option>
            {entries.map(entry => <option key={entry.id} value={entry.id}>{entry.config?.label ?? entry.id} · {entry.id}</option>)}
          </select>
          <span className="text-xs text-muted-foreground">Snapshot {stamp(data.capturedAt)}</span>
          <button type="button" data-testid="button-plan-node" onClick={() => start("__new__")}
            className="ml-auto flex items-center gap-2 rounded-lg border border-cyan-400/40 px-3 py-2 text-xs font-semibold text-cyan-300 hover:bg-cyan-400/10"><Plus className="h-3.5 w-3.5" /> Plan a node</button>
        </div>
        {view === "all" && <div>
          <h3 className="mb-3 font-mono text-[11px] font-bold uppercase tracking-widest text-muted-foreground">Product groups · configured active nodes only</h3>
          <div className="grid gap-2 sm:grid-cols-2">
            {data.catalog.map(product => {
              const count = active.filter(node => node.productIds.includes(product.id)).length;
              return <div key={product.id} data-testid={`group-${product.id}`} className="flex items-start justify-between gap-4 rounded-xl border border-border/25 bg-muted/10 p-3">
                <div><div className="text-sm font-semibold">{product.label}</div><p className="mt-1 text-[11px] text-muted-foreground">{product.controlBoundary}</p>
                  {product.id === "pen-testing-pi" && <p data-testid="group-pen-testing-evidence" className="mt-2 text-[11px] text-amber-200">
                    Pi2 signed owner/campaign receipts: {!chainReady ? "unknown · governance source loading or unavailable" : chainGapped ? `total unknown · ${penEvidence.length} observed in returned window (source gaps)` : `${penEvidence.length} in returned window (up to 100 owner governance events)`}. Historical receipts, not activation.
                  </p>}
                </div>
                <span className="shrink-0 font-mono text-xl text-cyan-300" aria-label={`${count} configured active nodes`}>{count}</span>
              </div>;
            })}
          </div>
        </div>}
        {signedUnknown && <p role="status" className="rounded-lg border border-amber-500/25 px-3 py-2 text-xs text-amber-200">Signed fleet unavailable; presence is unknown. Planned nodes are not online.</p>}
        {!entries.length && <div data-testid="status-capabilities-empty" className="rounded-xl border border-dashed border-border/40 px-5 py-10 text-center"><ShieldCheck className="mx-auto mb-3 h-6 w-6 text-cyan-300" /><h3 className="font-semibold">No nodes on this board yet</h3><p className="mt-1 text-sm text-muted-foreground">Plan a node or enroll a signed identity. Neither action implies product activity.</p></div>}
        {visible.map(entry => {
          const status = entry.signed && signedFleet ? effectiveSignedStatus(entry.signed, signedFleet.freshnessSeconds, Date.now(), signedFleet.capturedAt) : null;
          const linked = nodeLinkedEvents(chain.error ? [] : chain.data?.events ?? [], entry.signed);
          const pi2Events = chainReady ? pi2EvidenceForNode(chain.data.events, entry) : [];
          return <article key={entry.id} data-testid={`node-capability-${entry.id}`} className="overflow-hidden rounded-xl border border-border/35 bg-background/30">
            <div className="flex flex-wrap items-start gap-3 border-b border-border/25 p-4 sm:p-5">
              <span className={`mt-1 h-2.5 w-2.5 shrink-0 rounded-full ${status === "online" ? "bg-emerald-400" : status === "stale" ? "bg-amber-400" : "bg-muted-foreground/50"}`} />
              <div className="min-w-0 flex-1">
                <h3 className="font-semibold">{entry.config?.label ?? entry.id}</h3>
                <p className="mt-1 break-all font-mono text-[11px] text-cyan-300">{entry.id}</p>
                <p className="mt-1 text-xs text-muted-foreground">{entry.config?.role ?? entry.signed?.role ?? "Role not configured"} · {entry.config?.retired ? "Retired configuration" : entry.config ? "Owner configured" : "No product configuration"} · {status === "online" ? "Signed presence online" : status === "stale" ? "Historical signed receipt / stale" : status === "enrolled" ? "Key enrolled; no current verified receipt" : signedUnknown ? "Signed status unknown" : "No signed identity"}</p>
              </div>
              <div className="text-right text-[11px] text-muted-foreground"><div>Revision {entry.config?.revision ?? "—"}</div><div>Updated {stamp(entry.config?.updatedAt)}</div></div>
              <button type="button" data-testid={`button-revise-${entry.id}`} onClick={() => start(entry.id, entry.config)}
                className="rounded-lg border border-border/40 px-3 py-1.5 text-xs hover:bg-muted/20">{entry.config ? "Revise" : "Configure"}</button>
              {entry.config && !entry.config.retired && <button type="button" data-testid={`button-retire-${entry.id}`}
                onClick={() => { if (owner && window.confirm(`Retire ${entry.id} configuration? Signed receipts remain independent.`)) save.mutate({ owner, id: entry.id, value: { label: entry.config!.label, role: entry.config!.role, productIds: entry.config!.productIds, expectedRevision: entry.config!.revision, retired: true } }); }}
                className="rounded-lg border border-amber-500/30 px-3 py-1.5 text-xs text-amber-300 hover:bg-amber-500/10">Retire</button>}
            </div>
            <div className="grid gap-5 p-4 sm:p-5 lg:grid-cols-[1fr_1.2fr]">
              <div>
                <div className="mb-3 font-mono text-[10px] uppercase tracking-widest text-muted-foreground">Independent source checks</div>
                <ol className="space-y-2 text-xs">
                  <li className="flex gap-2"><ArrowRight className="h-3.5 w-3.5 text-cyan-300" /> Configuration: {entry.config ? `observed · revision ${entry.config.revision}${entry.config.retired ? " · retired" : ""}` : "missing"}</li>
                  <li className="flex gap-2"><ArrowRight className="h-3.5 w-3.5 text-cyan-300" /> Signed receipt: {entry.signed?.receiptHash ? `observed · ${status} · ${stamp(entry.signed.lastVerifiedAt)}` : entry.signed ? "missing · identity only" : "missing / source unknown"}</li>
                  <li className="flex gap-2"><ArrowRight className="h-3.5 w-3.5 text-cyan-300" /> Verified crypto packet, exact node + public key: {chain.error ? "source unavailable" : chain.isPending ? "source loading" : linked.length ? `${linked.length} node-associated receipt${linked.length === 1 ? "" : "s"}` : "missing verified linkage"}</li>
                </ol>
                {entry.signed?.receiptHash && <p className="mt-3 break-all font-mono text-[10px] text-muted-foreground">Receipt {entry.signed.receiptHash} · key {entry.signed.keyId ?? "not supplied"}</p>}
                {linked.length > 0 && <div className="mt-3 space-y-1">{linked.slice(0, 5).map(event => <p key={`${event.sourceClass}:${event.recordId}`} className="text-[11px] text-muted-foreground">{event.sourceClass} / {event.stage} · {stamp(event.recordedAt)} · {chain.data && Date.now() - Date.parse(chain.data.capturedAt) <= chain.data.freshnessSeconds * 1000 && Date.now() - Date.parse(event.recordedAt) <= chain.data.freshnessSeconds * 1000 && !["stopped", "expired"].includes(event.stage.toLowerCase()) ? "recent observation" : "historical record, not active authority"} · node-associated receipt, not proof of product effort or operation</p>)}</div>}
                <p className="mt-3 text-[11px] text-muted-foreground">Pi2 signed evidence has no verified public-key join to this heartbeat. Its separate campaign-bound lane below does not establish hardware provenance. Missing phases are not inferred from later receipts.</p>
              </div>
              <div>
                <div className="mb-3 font-mono text-[10px] uppercase tracking-widest text-muted-foreground">Products / evidence boundary</div>
                <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-1">{data.catalog.map(product => {
                  const assigned = entry.config?.productIds.includes(product.id);
                  return <div key={product.id} data-testid={`product-gap-${entry.id}-${product.id}`} className={`rounded-lg border px-3 py-2 text-xs ${assigned ? "border-cyan-400/25 bg-cyan-400/[0.035]" : "border-border/25"}`}>
                    <strong className="text-foreground">{product.label}</strong><span className="ml-2 text-muted-foreground">{assigned ? entry.config?.retired ? "Retired assignment" : "Configured intent" : "Not configured"}</span>
                    <p className="mt-1 text-amber-200/80">{product.id === "pen-testing-pi" && assigned
                      ? !chainReady ? "Pi2 signed-evidence source unknown; historical receipt count unknown."
                        : chainGapped ? "Historical Pi2 signed-receipt total unknown due to source gaps; see separate lane."
                          : `${pi2Events.length} historical Pi2 signed owner/campaign receipts in returned window; see separate lane. No current product activation proved.`
                      : "No product-operation evidence linked to this node."}</p>
                  </div>;
                })}</div>
              </div>
            </div>
            {entry.config?.productIds.includes("pen-testing-pi") && <section data-testid={`lane-pi2-evidence-${entry.id}`} className="border-t border-border/25 bg-cyan-400/[0.025] px-4 py-4 sm:px-5">
              <h4 className="font-mono text-[10px] font-bold uppercase tracking-[0.13em] text-cyan-300">Historical Pi2 signed evidence · owner/campaign-bound</h4>
              <p className="mt-1 text-xs text-muted-foreground">Distinct from the crypto heartbeat. A server-verified owner-bound signed receipt for this node and campaign; not hardware provenance, current product activation, or a currently valid key. Recent returned window only: governance feed is capped at 100 owner events across sources.</p>
              {!chainReady ? <p role="status" className="mt-3 text-xs text-amber-200">Unknown · governance source {chain.error ? "unavailable" : "loading"}. No zero-evidence claim.</p>
                : <div className="mt-3">
                  <p className="text-xs text-amber-200">{chainGapped ? `Total unknown: source gaps; ${pi2Events.length} matching receipts observed in returned window.` : `${pi2Events.length} matching receipts in returned window; earlier records may exist.`}</p>
                  {pi2Events.length === 0 && <p className="mt-2 text-xs text-muted-foreground">No matching signed receipts in returned window. Earlier activity is unknown.</p>}
                  <ol className="mt-2 space-y-2">{pi2Events.slice(0, 5).map((event, index) =>
                    <li key={`${event.recordId}-${index}`} data-testid={`row-pi2-evidence-${entry.id}-${index}`} className="rounded-lg border border-border/25 px-3 py-2 text-xs">
                      <div className="flex flex-wrap gap-x-3 gap-y-1"><span className="font-semibold">{event.stage}</span><time dateTime={event.recordedAt} className="text-muted-foreground">{stamp(event.recordedAt)}</time><span className="text-amber-200">Historical · not active authority</span></div>
                      <div className="mt-1 break-all font-mono text-[10px] text-muted-foreground">Campaign {event.campaignId} · Receipt {event.receiptHash}</div>
                    </li>)}</ol>
                  {pi2Events.length > 5 && <p className="mt-2 text-[11px] text-muted-foreground">Showing 5 of {pi2Events.length} matching records in the returned window.</p>}
                </div>}
            </section>}
          </article>;
        })}
        <div className="grid gap-3 sm:grid-cols-2">
          <div className="rounded-xl border border-border/30 p-4 text-xs text-muted-foreground"><h3 className="mb-2 font-semibold text-foreground">Governance event source</h3>{chain.error ? <p role="alert">Unavailable: {chain.error.message}. Evidence and gaps unknown.</p> : chain.isPending ? <p role="status">Loading governance source; evidence and gaps unknown.</p> : chain.data ? <div><p>{chain.data.events.length} owner events · {chain.data.gaps.length} source gaps. Crypto receipts join the signed roster only on verified public node + public key. Pi2 signed evidence joins the separately configured Pen Testing Pi lane on exact owner/campaign-bound node ID; it does not join a hardware key or prove current operation. The returned feed is limited to 100 owner events, so these are not complete chain totals.</p>{chain.data.gaps.length > 0 && <ul className="mt-3 space-y-2">{chain.data.gaps.map((gap, index) => <li key={`${gap.sourceClass}-${index}`} className="rounded-lg border border-amber-500/20 p-2 text-amber-200/80">{gap.sourceClass} · {gap.transportStatus} / {gap.provenanceStatus}: {gap.detail}</li>)}</ul>}</div> : <p role="status">Governance source unavailable; evidence and gaps unknown.</p>}</div>
          <div className="rounded-xl border border-border/30 p-4 text-xs text-muted-foreground"><h3 className="mb-2 font-semibold text-foreground">PCM command lifecycle source</h3>{pcm.error ? <p role="alert">Unavailable: {pcm.error.message}. Actions unknown.</p> : pcm.isPending ? <p role="status">Loading PCM source; actions unknown.</p> : pcm.data ? <div><p>{pcm.data.buckets.blocked.length} denied/stop records · {pcm.data.gaps.length} gaps. Feed is unlinked to verified node keys or campaigns; no per-node attribution or containment outcome.</p>{pcm.data.buckets.blocked.slice(0, 3).map(action => <p key={action.recordId} className="mt-2 font-mono text-[10px]">{action.eventType} · {stamp(action.occurredAt)} · {Date.now() - Date.parse(pcm.data!.capturedAt) <= pcm.data!.freshnessSeconds * 1000 && Date.now() - Date.parse(action.occurredAt) <= pcm.data!.freshnessSeconds * 1000 ? "recent record" : "historical record, not active authority"} · unlinked</p>)}</div> : <p role="status">PCM source unavailable; actions unknown.</p>}</div>
        </div>
        <div data-testid="lane-governor-owner-wide" className="rounded-xl border border-border/30 p-4 text-xs text-muted-foreground">
          <h3 className="font-semibold text-foreground">AI Governor · owner-wide, unassigned</h3>
          <p className="mt-1">Project receipts in the owner governance window are not attributed to any Pi or to product operation. A Governor hash-chain receipt is not a signed hardware receipt.</p>
          {!chainReady ? <p role="status" className="mt-2 text-amber-200">Unknown · governance source {chain.error ? "unavailable" : "loading"}.</p>
            : <div className="mt-2"><p>{chainGapped ? "Total unknown due to source gaps" : `${governorEvidence.length} in returned 100-event window`}; {governorEvidence.length} observed owner-wide.</p>
              {governorEvidence.slice(0, 5).map(event => <p key={`${event.sourceClass}-${event.recordId}`} className="mt-2 break-all font-mono text-[10px]">Project {event.projectId} · Receipt {event.receiptHash} · {event.stage} · {stamp(event.recordedAt)} · historical, unassigned</p>)}
            </div>}
        </div>
        <div className="rounded-xl border border-border/30 p-4">
          <h3 className="flex items-center gap-2 text-sm font-semibold"><Clock3 className="h-4 w-4 text-cyan-300" /> Configuration history</h3>
          <p className="mt-1 text-xs text-muted-foreground">Owner change audit only; not cryptographic custody or a signed receipt.</p>
          {data.historyTruncated && <p role="status" data-testid="status-history-truncated" className="mt-2 text-xs text-amber-200">History truncated by the source. Older configuration changes are not shown; this is not a complete chain.</p>}
          {data.changes.length ? <ol className="mt-3 max-h-48 divide-y divide-border/20 overflow-auto">{[...data.changes].sort((a, b) => b.changedAt.localeCompare(a.changedAt)).map((change, index) =>
            <li key={`${change.nodeId}-${change.revision}-${index}`} className="flex flex-wrap gap-x-3 gap-y-1 py-2 text-xs"><span className="font-mono text-cyan-300">{change.nodeId}</span><span>{change.action} · rev {change.revision}</span><span className="text-muted-foreground">{change.previousProductIds.join(", ") || "none"} → {change.productIds.join(", ") || "none"}</span>{change.actorSubject && <span className="break-all font-mono text-muted-foreground">Actor {change.actorSubject}</span>}<time className="ml-auto text-muted-foreground" dateTime={change.changedAt}>{stamp(change.changedAt)}</time></li>)}</ol> : <p className="mt-3 text-xs text-muted-foreground">No configuration changes in the returned window; earlier phases and records are not inferred.</p>}
        </div>
      </div>}
      {editing && data && !capabilities.error && <div role="dialog" aria-modal="true" aria-labelledby="capability-editor-title" className="fixed inset-0 z-50 flex items-center justify-center bg-background/85 p-4">
        <form onSubmit={submit} className="max-h-[90dvh] w-full max-w-lg overflow-y-auto rounded-2xl border border-cyan-400/30 bg-card p-5 shadow-2xl sm:p-7">
          <h2 id="capability-editor-title" className="text-lg font-bold">{editing === "__new__" ? "Plan a node" : `Revise ${editing}`}</h2>
          <p className="mt-1 text-xs text-muted-foreground">Owner configuration only. Nothing here buys, provisions, or activates a product.</p>
          {conflict && <p role="alert" className="mt-3 rounded-lg border border-amber-500/40 p-3 text-xs text-amber-200">Revision conflict. Latest data was fetched. Close and reopen this editor to review the new revision before saving.</p>}
          <div className="mt-5 space-y-4">
            <label className="block text-xs font-semibold">Node ID<input data-testid="input-capability-node-id" required minLength={2} maxLength={128} pattern="[A-Za-z0-9._:-]+" value={newId} disabled={editing !== "__new__"} onChange={event => setNewId(event.target.value)} className="mt-1 block w-full rounded-lg border border-border/40 bg-background p-2.5 font-mono text-sm" /></label>
            <label className="block text-xs font-semibold">Label<input data-testid="input-capability-label" required maxLength={160} value={draft.label} onChange={event => setDraft(current => ({ ...current, label: event.target.value }))} className="mt-1 block w-full rounded-lg border border-border/40 bg-background p-2.5 text-sm" /></label>
            <label className="block text-xs font-semibold">Role<input data-testid="input-capability-role" required maxLength={100} value={draft.role} onChange={event => setDraft(current => ({ ...current, role: event.target.value }))} className="mt-1 block w-full rounded-lg border border-border/40 bg-background p-2.5 text-sm" /></label>
            <fieldset><legend className="mb-2 text-xs font-semibold">Configured products</legend><div className="grid gap-2 sm:grid-cols-2">{PRODUCT_IDS.map(id => {
              const product = data.catalog.find(item => item.id === id);
              return <label key={id} className="flex items-start gap-2 rounded-lg border border-border/25 p-2 text-xs"><input data-testid={`checkbox-product-${id}`} type="checkbox" checked={draft.productIds.includes(id)} onChange={event => setDraft(current => ({ ...current, productIds: event.target.checked ? [...current.productIds, id] : current.productIds.filter(item => item !== id) }))} className="mt-0.5 accent-cyan-400" /><span>{product?.label ?? id}<small className="mt-0.5 block text-muted-foreground">{product?.controlBoundary}</small></span></label>;
            })}</div></fieldset>
            {editing !== "__new__" && <label className="flex gap-2 text-xs"><input data-testid="checkbox-capability-retired" type="checkbox" checked={draft.retired} onChange={event => setDraft(current => ({ ...current, retired: event.target.checked }))} /> Retire this configuration</label>}
          </div>
          {message && <p role="alert" className="mt-3 text-xs text-amber-300">{message}</p>}
          <div className="mt-6 flex justify-end gap-2"><button type="button" data-testid="button-cancel-capability" onClick={() => { setEditing(null); setMessage(null); }} className="rounded-lg border border-border/40 px-4 py-2 text-sm">Cancel</button><button data-testid="button-save-capability" type="submit" disabled={save.isPending || conflict} className="rounded-lg bg-cyan-500 px-4 py-2 text-sm font-semibold text-slate-950 disabled:opacity-50">{save.isPending ? "Saving…" : "Save configuration"}</button></div>
        </form>
      </div>}
      {message && !editing && <p role="status" data-testid="status-capability-save" className="mt-4 text-xs text-cyan-300">{message}</p>}
    </section>
  );
}