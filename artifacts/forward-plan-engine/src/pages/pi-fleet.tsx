import { useEffect, useState } from 'react';
import { Link } from 'wouter';
import { ArrowUpRight, Clock3, Laptop2, RefreshCw, ShieldCheck, RadioTower, Crosshair } from 'lucide-react';
import { PageHeader } from '@/components/fpe/shell';
import { useGetSignedPiFleet, useGetHubLocalFleet } from '@/lib/api';
import type { SignedFleetNode } from '@/lib/api';
import { fleetNodeState, roleObservation, stateMessage } from '@/lib/fleet-evidence';
import type { PiRole, RoleObservation } from '@/lib/fleet-evidence';

function time(value: string | null | undefined) {
  if (!value || !Number.isFinite(Date.parse(value))) return 'Not observed';
  return new Date(value).toLocaleString();
}

function Node({ node, status }: { node: SignedFleetNode; status: string }) {
  return <div className="fleet-row grid gap-3 px-5 py-4 md:grid-cols-[minmax(0,1fr)_120px_minmax(0,1.4fr)] md:items-center" data-testid={`row-signed-${node.nodeId}`}>
    <div className="min-w-0"><div className="break-all font-mono text-sm font-semibold text-foreground">{node.nodeId}</div><div className="mt-1 text-xs text-muted-foreground">Role: {node.role ?? 'Unreported'} · Key: <span className="break-all font-mono">{node.keyId ?? 'Unreported'}</span></div></div>
    <span className={`w-fit rounded border px-2 py-1 font-mono text-[10px] uppercase tracking-widest ${status === 'online' ? 'border-teal-600/60 text-teal-300' : status === 'stale' ? 'border-amber-600/60 text-amber-300' : 'border-slate-600 text-slate-300'}`} data-testid={`status-signed-${node.nodeId}`}>{status}</span>
    <div className="min-w-0 text-xs leading-5 text-muted-foreground">
      <div>Received {time(node.lastReceivedAt)} · Verified {time(node.lastVerifiedAt)}</div>
      <div className="break-all font-mono text-[10px]">Receipt {node.receiptHash ?? 'None'} · Epoch {node.epochSeq ?? '—'}</div>
    </div>
  </div>;
}

function RoleCard({ role, observation }: { role: PiRole; observation: RoleObservation }) {
  const offense = role === 'pentest';
  const label = offense ? 'Offense / Pi 2' : 'Defense / Pi 1';
  const stateText = {
    online: 'Fresh signed receipt', stale: 'Last receipt stale', enrolled: 'Enrolled / no fresh receipt',
    missing: 'No owner-bound role receipt', unknown: 'Evidence unavailable', ambiguous: 'Multiple nodes / role unresolved',
  }[observation.state];
  return <article className="fleet-panel p-5 md:p-6" aria-label={label} data-testid={`card-role-${role}`}>
    <div className={`fleet-kicker flex items-center gap-2 ${offense ? '!text-[#e9b46b]' : ''}`}>{offense ? <Crosshair className="h-4 w-4" /> : <ShieldCheck className="h-4 w-4" />}{label}</div>
    <h2 className="mt-3 text-xl font-semibold">{offense ? 'Pen Testing Pi' : 'Sovereign Pi'}</h2>
    <p className="mt-2 text-sm leading-6 text-muted-foreground">{offense ? 'Authorized assessments on a separate node. An approved, active campaign with an exact target and technique is required before any test runs.' : 'Defensive observation and governance reporting. A receipt shows recent reporting, not that every sensor or control is operating.'}</p>
    <div className="fleet-row mt-5 flex flex-wrap items-center justify-between gap-2 pt-4">
      <span className={`font-mono text-xs ${observation.state === 'online' ? 'text-[#6ccbd2]' : 'text-[#e9b46b]'}`} data-testid={`status-role-${role}`}>{stateText}</span>
      {observation.nodeId && <span className="max-w-full break-all font-mono text-xs text-muted-foreground">{observation.nodeId}</span>}
    </div>
    <p className="mt-3 text-xs leading-5 text-muted-foreground">{offense ? 'Signed presence does not prove campaign authorization, execution, findings, or Packet Squirrel capture.' : 'Cloud presence does not prove this Mac Hub received the Pi’s traffic or that the local network is covered.'}</p>
    {offense ? <a href="/kojie-tools/pentest-pi" className="mt-4 inline-flex items-center gap-2 text-xs text-[#e9b46b] hover:underline">Open Pi 2 Center <ArrowUpRight className="h-3.5 w-3.5" /></a> : <Link href="/upgrades" className="mt-4 inline-flex items-center gap-2 text-xs text-[#6ccbd2] hover:underline">Explore Sovereign Pi <ArrowUpRight className="h-3.5 w-3.5" /></Link>}
  </article>;
}

export default function PiFleet() {
  const signed = useGetSignedPiFleet();
  const hub = useGetHubLocalFleet();
  const [now, setNow] = useState(Date.now());
  useEffect(() => { const timer = setInterval(() => setNow(Date.now()), 5000); return () => clearInterval(timer); }, []);
  const signedReady = signed.isFetchedAfterMount && !signed.isFetching && !signed.isError && !!signed.data;
  const hubReady = hub.isFetchedAfterMount && !hub.isFetching && !hub.isError && !!hub.data;
  const nodes = signedReady ? signed.data!.nodes : [];
  const online = nodes.filter(node => fleetNodeState(node, signed.data!, now) === 'online').length;
  return <main className="fleet-surface flex-1 overflow-y-auto pb-16">
    <PageHeader eyebrow="SovereignPi / offense + defense" title="Pi Fleet" description="Two distinct Pi roles. Signed presence, Mac Hub observation and permission to test are separate facts." actions={<button type="button" className="fleet-action" disabled={signed.isFetching || hub.isFetching} onClick={() => { void signed.refetch(); void hub.refetch(); }} data-testid="button-refresh-fleet"><RefreshCw className="h-3.5 w-3.5" /> Refresh both</button>} />
    <div className="mx-auto max-w-7xl space-y-6 px-4 py-6 md:px-8">
      <section aria-label="Offense and defense roles" className="space-y-4">
        <div className="fleet-kicker">The two-Pi operating model / evidence-first</div>
        <div className="grid gap-4 lg:grid-cols-2">
          <RoleCard role="sovereign" observation={roleObservation(signedReady ? signed.data! : null, 'sovereign', now)} />
          <RoleCard role="pentest" observation={roleObservation(signedReady ? signed.data! : null, 'pentest', now)} />
        </div>
        <p className="text-xs leading-5 text-muted-foreground">Role labels come only from owner-scoped signed fleet receipts. Unknown is not offline. A fresh Pi 2 receipt never authorizes an offensive action; the separate governed campaign must do that.</p>
      </section>
      <div className="fleet-fade flex flex-col gap-5 border-b fleet-rule pb-7 lg:flex-row lg:items-end lg:justify-between">
        <div><div className="fleet-kicker">01 / Owner-scoped cloud evidence</div><h1 className="fleet-heading mt-2 text-3xl font-semibold md:text-5xl">Presence is a receipt,<br/><span className="text-[#6ccbd2]">not a promise.</span></h1></div>
        <div className="max-w-md text-sm leading-6 text-muted-foreground">A signed cloud packet confirms a server-verified heartbeat from an enrolled key. It does not prove local Hub connectivity, device custody, packet capture, project harvest, or authorization for testing.</div>
      </div>
      <section className="fleet-panel overflow-hidden" aria-label="Signed cloud fleet">
        <div className="flex flex-wrap items-start justify-between gap-4 p-5 md:p-6">
          <div><div className="fleet-kicker flex items-center gap-2"><ShieldCheck className="h-4 w-4"/> Signed fleet / cloud</div><h2 className="mt-2 text-xl font-semibold">Verified node receipts</h2><p className="mt-1 text-xs text-muted-foreground">GET /api/telemetry/signed-fleet/mine · scoped to current owner</p></div>
          {signedReady && <div className="text-right" data-testid="text-signed-count"><strong className="font-mono text-3xl text-[#6ccbd2]">{online}</strong><span className="ml-2 text-sm text-muted-foreground">fresh / {nodes.length} enrolled</span></div>}
        </div>
        {signed.scopeUnavailable ? <div className="fleet-row p-5 text-sm text-amber-200" role="status" data-testid="status-signed-scope">Authenticated session identity unavailable. Account-scoped receipts are hidden; sign in or enable Clerk session access.</div> : (!signedReady && !signed.isError) && <div className="space-y-3 p-5" role="status" aria-label="Loading signed fleet">{[0,1,2].map(i => <div key={i} className="h-12 animate-pulse rounded bg-muted/40" />)}</div>}
        {signed.isError && <div className="fleet-row p-5 text-sm text-amber-200" role="alert" data-testid="status-signed-error">{stateMessage(signed.error, 'fleet')} <button type="button" className="fleet-action ml-2" onClick={() => void signed.refetch()} data-testid="button-retry-signed">Retry</button></div>}
        {signedReady && nodes.length === 0 && <div className="fleet-row p-6 text-sm text-muted-foreground" data-testid="status-signed-empty"><strong className="text-foreground">No owner-bound signed nodes for this account.</strong> This endpoint intentionally excludes legacy unscoped keys, even if those keys have fresh verified heartbeats. A node ID match is not proof of account ownership. To appear here, safely re-enroll with an owner-bound Ed25519 key or request authorized ownership binding; do not claim an unscoped node from its ID. <Link href="/pi-connect" className="mt-3 block w-fit text-[#6ccbd2] underline" data-testid="link-signed-enrollment-help">Review connection and enrollment guidance</Link></div>}
        {signedReady && nodes.map(node => <Node key={node.nodeId} node={node} status={fleetNodeState(node, signed.data!, now)} />)}
        {signedReady && <div className="fleet-row flex items-center gap-2 px-5 py-3 text-xs text-muted-foreground" data-testid="text-signed-freshness"><Clock3 className="h-3.5 w-3.5"/> Server snapshot {time(signed.data?.capturedAt)} · received at {time(new Date(signed.dataUpdatedAt).toISOString())} · max freshness {Math.min(signed.data?.freshnessSeconds ?? 150,150)}s</div>}
      </section>
      <section className="fleet-panel overflow-hidden" aria-label="Mac Hub observation">
        <div className="flex flex-wrap items-start justify-between gap-4 p-5 md:p-6"><div><div className="fleet-kicker flex items-center gap-2"><Laptop2 className="h-4 w-4"/> 02 / Local observation</div><h2 className="mt-2 text-xl font-semibold">Mac Hub view</h2><p className="mt-1 text-xs text-muted-foreground">Separate Mac-only owner-scoped observation. Never inferred from cloud receipts.</p></div><button type="button" className="fleet-action" disabled={hub.isFetching} onClick={() => void hub.refetch()} data-testid="button-refresh-hub"><RefreshCw className="h-3.5 w-3.5"/> Refresh Hub</button></div>
        {hub.scopeUnavailable ? <div className="fleet-row p-5 text-sm text-amber-200" role="status">Authenticated session identity unavailable. Mac Hub observation is hidden.</div> : (!hubReady && !hub.isError) && <div className="p-5" role="status"><div className="h-14 animate-pulse rounded bg-muted/40" /></div>}
        {hub.isError && <div className="fleet-row p-5 text-sm text-amber-200" role="status" data-testid="status-hub-error">{stateMessage(hub.error, 'hub')}</div>}
        {hubReady && <div className="fleet-row p-5 text-sm" data-testid="status-hub-observation"><div className="font-mono text-[#6ccbd2]">{hub.data!.hub.hubId}</div><div className="mt-1 text-xs text-muted-foreground">Observed {time(hub.data!.hub.observedAt)} · source {hub.data!.hub.source}</div><div className="mt-2 text-xs text-muted-foreground">Local signed receipt database; LAN adjacency and physical location are not verified.</div><div className="mt-4 text-xs text-muted-foreground">{hub.data!.nodes.length === 0 ? 'No nodes observed by this Hub.' : `${hub.data!.nodes.length} node observations from this Hub:`}</div>{hub.data!.nodes.map(node => <div key={node.nodeId} className="fleet-row mt-3 pt-3 font-mono text-xs">{node.nodeId} · {node.status} · {time(node.lastReceivedAt)}</div>)}</div>}
      </section>
      <div className="grid gap-4 md:grid-cols-2"><Link href="/pi-fleet/defense-case" className="fleet-panel group flex items-center justify-between p-5 hover:border-[#6ccbd2]" data-testid="link-defense-case"><div><div className="fleet-kicker">Defense case</div><h3 className="mt-2 text-lg font-semibold">AI escape simulation map</h3><p className="mt-1 text-xs text-muted-foreground">Controls, catalogue, and provenance of current results.</p></div><ArrowUpRight className="h-5 w-5 text-[#6ccbd2]"/></Link><Link href="/pi-connect" className="fleet-panel group flex items-center justify-between p-5 hover:border-[#e9b46b]" data-testid="link-demo-pi-connect"><div><div className="fleet-kicker !text-[#e9b46b]">Separate demo plane</div><h3 className="mt-2 text-lg font-semibold">Pi Connect</h3><p className="mt-1 text-xs text-muted-foreground">Volatile simulated heartbeat; not signed fleet evidence.</p></div><RadioTower className="h-5 w-5 text-[#e9b46b]"/></Link></div>
    </div>
  </main>;
}