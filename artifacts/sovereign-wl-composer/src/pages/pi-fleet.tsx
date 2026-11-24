import React, { useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react';
import {
  Activity, AlertTriangle, Check, ChevronDown, ChevronUp, Copy, Cpu,
  KeyRound, Loader2, Radio, RefreshCw, RotateCcw, Search, Server,
  ShieldCheck, Terminal, Wifi, WifiOff, XCircle,
} from 'lucide-react';
import type { LucideIcon } from 'lucide-react';

import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { useWorkspaceStore } from '@/lib/use-workspace';
import { useCustomerSession } from '@/lib/customer-api';
import { fleetScopeKey } from '@/lib/pi-fleet-identity.mjs';
import { parseSignedPresence } from '@/lib/signed-fleet-read';
import { createFleetRequest, FleetApiError } from '@/lib/fleet-request';
import { isLocalOperatorAccessEnabled, getVerifiedLocalOperatorToken, LOCAL_OPERATOR_CHANGED_EVENT } from '@workspace/api-client-react';
import { signedFleetSummary, signedReceiptStatusLabel } from '@/lib/signed-fleet-presentation.mjs';

type Health = 'online' | 'stale' | 'dead';
type CommandType = 'ping' | 'status' | 'recertify' | 'update' | 'restart';

type FleetNode = {
  node_id: string;
  wl_id: string | null;
  current_version: string | null;
  target_version: string | null;
  last_check_at: string | null;
  last_ack_at: string | null;
  ack_status: string | null;
  ip_addr: string | null;
  hostname: string | null;
  arc_enrolled: boolean;
  identity_class?: string;
  health: Health;
  health_score: number;
  pending_cmds: number;
  open_alerts: number;
};

type FleetAlert = {
  id: string;
  node_id: string;
  severity: string;
  source: string | null;
  message: string;
  ts: string;
  acked_at: string | null;
};

type CommandReceipt = {
  id: string;
  node_id: string;
  command_type: string;
  status: string;
  issued_at: string;
  sent_at: string | null;
  acked_at: string | null;
  crta_cr: string | null;
  result: unknown;
};

type FleetSnapshot = {
  ok: boolean;
  nodes: FleetNode[];
  total: number;
  online: number;
  stale: number;
  dead: number;
  fleetScore: number;
};

type SignedNode = {
  nodeId: string;
  role: string | null;
  keyId: string;
  status: 'online' | 'stale' | 'enrolled' | 'revoked';
  lastVerifiedAt: string | null;
  lastReceivedAt: string | null;
  lastIssuedAt: string | null;
  receiptHash: string | null;
  payload: { label?: string; hostname?: string };
};

type SignedFleet = {
  nodes: SignedNode[];
  capturedAt: string;
  freshnessSeconds: number;
};

function fleetReadFailure(cause: unknown) {
  if (cause instanceof FleetApiError) {
    if (cause.status === 401) return 'The server did not recognize a session for this source. Sign in here, or reopen the local Hub launcher for local custody.';
    if (cause.status === 403) return 'Access denied for this account or workspace. Signing in is not workspace membership; ask the workspace owner to check access.';
    if (cause.status === 409 || /local_hub|mac_hub/.test(cause.message)) return 'Local Hub source disconnected. Open Composer on the original Mac Hub with its retained database and local operator session; no enrollment has been changed.';
  }
  return 'Source unavailable. Check the server connection and retry. This does not mean your account or Pi enrollment is invalid.';
}

// Local token changes invalidate presentation only. The server verifies every read.
function subscribeAuth(onChange: () => void) {
  window.addEventListener('storage', onChange);
  window.addEventListener('focus', onChange);
  window.addEventListener(LOCAL_OPERATOR_CHANGED_EVENT, onChange);
  window.addEventListener('gp-auth-changed', onChange);
  const timer = window.setInterval(onChange, 500);
  return () => {
    window.removeEventListener('storage', onChange);
    window.removeEventListener('focus', onChange);
    window.removeEventListener(LOCAL_OPERATOR_CHANGED_EVENT, onChange);
    window.removeEventListener('gp-auth-changed', onChange);
    window.clearInterval(timer);
  };
}

function useFleetAuthToken() {
  return useSyncExternalStore(subscribeAuth, () => localStorage.getItem('platform_token'), () => null);
}

function relativeTime(value: string | null) {
  if (!value) return 'never';
  const seconds = Math.max(0, Math.floor((Date.now() - new Date(value).getTime()) / 1000));
  if (seconds < 10) return 'just now';
  if (seconds < 60) return `${seconds}s ago`;
  const minutes = Math.floor(seconds / 60);
  if (minutes < 60) return `${minutes}m ago`;
  const hours = Math.floor(minutes / 60);
  return hours < 24 ? `${hours}h ago` : `${Math.floor(hours / 24)}d ago`;
}

const commandLabels: Record<CommandType, string> = {
  ping: 'Ping',
  status: 'Status',
  recertify: 'Recertify',
  update: 'Update',
  restart: 'Restart',
};

export default function PiFleetPage() {
  const session = useCustomerSession();
  const localToken = useFleetAuthToken();
  const { config } = useWorkspaceStore();
  const local = isLocalOperatorAccessEnabled();
  const [source, setSource] = useState<'cloud' | 'hub-local'>(local ? 'hub-local' : 'cloud');
  const workspace = config.partnerRegistrySlug || config.workspaceSlug;
  const subject = local ? localToken : session.isSignedIn ? session.userId : null;
  const scope = fleetScopeKey(local ? 'platform' : 'clerk', subject,
    JSON.stringify([workspace, config.workspaceSlug]), source, session.isLoaded);
  // Updated during render, before effects: an old tree cannot publish late reads.
  const current = useRef(scope);
  current.current = scope;
  return <PiFleetContent key={scope} authSubject={subject} local={local} source={source}
    setSource={setSource} isCurrent={() => current.current === scope &&
      (local ? localStorage.getItem('platform_token') === localToken : session.currentUserId() === session.userId)} />;
}

function PiFleetContent({ authSubject, local, source, setSource, isCurrent }: {
  authSubject: string | null; local: boolean; source: 'cloud' | 'hub-local';
  setSource: (source: 'cloud' | 'hub-local') => void; isCurrent: () => boolean;
}) {
  const session = useCustomerSession();
  const mounted = useRef(true);
  useEffect(() => { mounted.current = true; return () => { mounted.current = false; }; }, []);
  const apiJson = createFleetRequest({ local,
    isCurrent: () => !!authSubject && isCurrent() && mounted.current,
    localToken: () => getVerifiedLocalOperatorToken('/api'),
  });
  const { config, isLoaded } = useWorkspaceStore();
  const [snapshot, setSnapshot] = useState<FleetSnapshot | null>(null);
  const [signedResult, setSignedResult] = useState<{
    fleet: SignedFleet | null;
    error: string | null;
  } | null>(null);
  const [alerts, setAlerts] = useState<FleetAlert[]>([]);
  const [audit, setAudit] = useState<CommandReceipt[]>([]);
  const [readErrors, setReadErrors] = useState<Record<string, string>>({});
  const pending = useRef({ workspace: false, signed: false });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<FleetApiError | null>(null);
  const [lastRefresh, setLastRefresh] = useState<Date | null>(null);
  const [search, setSearch] = useState('');
  const [healthFilter, setHealthFilter] = useState<'all' | Health>('all');
  const [expanded, setExpanded] = useState<string | null>(null);
  const [busyCommand, setBusyCommand] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<Record<string, string>>({});
  const [tab, setTab] = useState<'fleet' | 'audit' | 'enroll'>('fleet');
  const [enrollNodeId, setEnrollNodeId] = useState('');
  const [forceReenroll, setForceReenroll] = useState(false);
  const [enrolling, setEnrolling] = useState(false);
  const [enrollError, setEnrollError] = useState<string | null>(null);
  const [oneTimeSecret, setOneTimeSecret] = useState<{ nodeId: string; secret: string } | null>(null);
  const [copied, setCopied] = useState(false);

  const wlId = config.partnerRegistrySlug || config.workspaceSlug;
  const signedFleet = signedResult?.fleet;
  const signedFleetError = signedResult?.error;
  const signedNodes = signedFleet?.nodes ?? [];
  const signedCounts = signedFleetSummary(signedNodes);
  const roleSignedCount = (pattern: RegExp) => signedNodes.filter((node) =>
    pattern.test(`${node.role ?? ''} ${node.payload?.label ?? ''} ${node.payload?.hostname ?? ''}`),
  ).length;

  const loadFleet = useCallback(async (quiet = false) => {
    if (pending.current.workspace) return;
    pending.current.workspace = true;
    if (!quiet) setLoading(true);
    try {
      const query = encodeURIComponent(wlId);
      async function read<T>(name: string, request: Promise<T>, accept: (value: T) => void, clear: () => void) {
        try {
          const value = await request;
          if (!isCurrent() || !mounted.current) return;
          accept(value);
          setReadErrors(current => { const next = { ...current }; delete next[name]; return next; });
        } catch (cause) {
          if (!isCurrent() || !mounted.current) return;
          clear();
          setReadErrors(current => ({ ...current, [name]: fleetReadFailure(cause) }));
          if (name === 'Fleet') setError(cause instanceof FleetApiError ? cause : new FleetApiError(0, 'Fleet connection unavailable'));
        }
      }
      await Promise.all([
        read('Fleet', apiJson<FleetSnapshot>(`/hcc/fleet?wlId=${query}`), fleet => {
          setSnapshot(fleet); setError(null); setLastRefresh(new Date());
        }, () => setSnapshot(null)),
        read('Alerts', apiJson<{ alerts: FleetAlert[] }>(`/hcc/alerts?unacked=true&limit=50&wlId=${query}`),
          value => setAlerts(value.alerts ?? []), () => setAlerts([])),
        read('Audit', apiJson<{ audit: CommandReceipt[] }>(`/hcc/audit?limit=100&wlId=${query}`),
          value => setAudit(value.audit ?? []), () => setAudit([])),
      ]);
    } catch (cause) {
      setError(cause instanceof FleetApiError ? cause : new FleetApiError(0, 'fleet_service_unavailable'));
    } finally {
      pending.current.workspace = false;
      setLoading(false);
    }
  }, [wlId]);

  const loadSignedFleet = useCallback(async () => {
    if (!authSubject) {
      setSignedResult(null);
      return;
    }
    if (pending.current.signed) return;
    pending.current.signed = true;
    try {
      const fleet = await apiJson<SignedFleet>(source === 'hub-local'
        ? '/telemetry/hub-local/signed-fleet/mine' : '/telemetry/signed-fleet/mine');
      parseSignedPresence(fleet);
      if (isCurrent() && mounted.current) {
        setSignedResult({ fleet, error: null });
      }
    } catch (cause) {
      if (isCurrent() && mounted.current) {
        setSignedResult({
          fleet: null,
          error: fleetReadFailure(cause),
        });
      }
    } finally {
      pending.current.signed = false;
    }
  }, [authSubject, source]);

  useEffect(() => {
    // Invalidate immediately on auth change; async results from the old owner
    // cannot commit even if their HTTP response arrives later.
    setSignedResult(null);
    if (!isLoaded || !authSubject || (!local && !session.isLoaded)) return;
    void loadSignedFleet();
    const timer = window.setInterval(() => void loadSignedFleet(), 5_000);
    return () => window.clearInterval(timer);
  }, [isLoaded, authSubject, loadSignedFleet, session.isLoaded, local]);

  useEffect(() => {
    if (!isLoaded || !authSubject || (!local && !session.isLoaded)) { setLoading(false); return; }
    void loadFleet();
    const timer = window.setInterval(() => void loadFleet(true), 5_000);
    return () => window.clearInterval(timer);
  }, [isLoaded, loadFleet, authSubject, session.isLoaded, local]);

  const filteredNodes = useMemo(() => {
    const query = search.trim().toLowerCase();
    return (snapshot?.nodes ?? []).filter((node) => {
      if (healthFilter !== 'all' && node.health !== healthFilter) return false;
      if (!query) return true;
      return [node.node_id, node.hostname, node.ip_addr].some((value) => value?.toLowerCase().includes(query));
    });
  }, [snapshot, search, healthFilter]);

  async function issueCommand(nodeId: string, commandType: CommandType) {
    if ((commandType === 'restart' || commandType === 'update') &&
        !window.confirm(`${commandLabels[commandType]} ${nodeId}? The command will be queued for the enrolled Pi agent.`)) return;
    const key = `${nodeId}:${commandType}`;
    setBusyCommand(key);
    try {
      const receipt = await apiJson<{ commandId: string; crtaCr: string }>('/hcc/command', {
        method: 'POST',
        body: JSON.stringify({ nodeId, commandType, wlId }),
      });
      setFeedback((current) => ({ ...current, [key]: `Queued · ${receipt.crtaCr.slice(0, 10)}…` }));
      await loadFleet(true);
    } catch (cause) {
      setFeedback((current) => ({
        ...current,
        [key]: cause instanceof Error ? cause.message : 'Command failed',
      }));
    } finally {
      setBusyCommand(null);
    }
  }

  async function acknowledgeAlert(alertId: string) {
    try {
      await apiJson(`/hcc/alerts/${encodeURIComponent(alertId)}/ack`, {
        method: 'POST',
        body: JSON.stringify({ wlId }),
      });
      await loadFleet(true);
    } catch (cause) {
      setError(cause instanceof FleetApiError ? cause : new FleetApiError(0, 'alert_ack_failed'));
    }
  }

  async function enrollNode() {
    const nodeId = enrollNodeId.trim();
    if (!nodeId) return;
    if (/\bpi[\s_-]*3\b|spider[\s_-]*claw|collector/i.test(nodeId)) {
      setEnrollError('Dedicated Pi 3 SpiderClaw enrollment is unsupported; no credential was issued.');
      return;
    }
    if (forceReenroll && !window.confirm(`Rotate the ARC credential for ${nodeId}? The existing Pi credential will stop working.`)) return;
    setEnrolling(true);
    setEnrollError(null);
    setOneTimeSecret(null);
    try {
      const result = await apiJson<{ nodeId: string; nodeArcSecret: string }>('/arc/enroll', {
        method: 'POST',
        body: JSON.stringify({ nodeId, wlId, forceReenroll }),
      });
      setOneTimeSecret({ nodeId: result.nodeId, secret: result.nodeArcSecret });
      setEnrollNodeId('');
      await loadFleet(true);
    } catch (cause) {
      setEnrollError(cause instanceof Error ? cause.message : 'Enrollment failed');
    } finally {
      setEnrolling(false);
    }
  }

  async function copySecret() {
    if (!oneTimeSecret) return;
    await navigator.clipboard.writeText(`NODE_ARC_SECRET=${oneTimeSecret.secret}`);
    setCopied(true);
    window.setTimeout(() => setCopied(false), 2_000);
  }

  if (!isLoaded) return <div role="status" className="p-8 text-sm text-muted-foreground">Loading Composer browser session and workspace…</div>;

  const authFailure = error?.status === 401 || error?.status === 403;
  const operational = !!snapshot && !error;

  return (
    <div className="p-4 md:p-8 max-w-7xl mx-auto w-full animate-in fade-in duration-300">
      <div className="flex flex-col md:flex-row md:items-start justify-between gap-4 mb-6">
        <div>
          <div className="flex items-center gap-2 mb-2 text-xs font-mono uppercase tracking-widest text-muted-foreground">
            <Radio className="w-4 h-4 text-accent" /> Governed live operations
          </div>
          <h1 className="text-2xl md:text-3xl font-bold tracking-tight">Sovereign Pi Fleet Control</h1>
          <p className="text-sm text-muted-foreground mt-2 max-w-3xl">
            Live authenticated control for {config.organizationName}. Node evidence and commands are isolated to
            workspace <span className="font-mono text-foreground">{wlId}</span>.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <Badge variant={operational ? 'success' : 'warning'} className="px-3 py-1">
            {operational ? <><Wifi className="w-3 h-3 mr-1" /> Live</> : <><WifiOff className="w-3 h-3 mr-1" /> Disconnected</>}
          </Badge>
          <Button variant="outline" size="sm" onClick={() => { void loadFleet(); void loadSignedFleet(); }} disabled={loading}>
            <RefreshCw className={`w-4 h-4 mr-2 ${loading ? 'animate-spin' : ''}`} /> Refresh
          </Button>
        </div>
      </div>

      <Card className="mb-6"><CardContent className="p-5 space-y-3">
        <label className="block text-sm font-semibold">Signed enrollment custody source
          <select aria-label="Signed enrollment custody source" value={source} onChange={e => setSource(e.target.value as 'cloud' | 'hub-local')} className="ml-3 rounded border bg-background p-2">
            <option value="cloud">Current server · owner receipts</option>
            <option value="hub-local">Installed Mac Hub · retained enrollment</option>
          </select>
        </label>
        <p className="text-sm text-muted-foreground">Pi 1 was reported enrolled on the Mac Hub. Cloud and local accounts are separate; an empty cloud result does not mean its retained local enrollment is missing. This source selector only reads; it never enrolls or rotates keys.</p>
        {source === 'hub-local' && <p className="text-sm">Open this Composer page on the original Mac Hub using its configured local address and supported local operator session. The cloud preview cannot connect to your Mac’s local database. A missing connection does not revoke Pi 1. Do not re-enroll to repair visibility.</p>}
        {!authSubject && <div role="alert">{!session.isLoaded ? 'Loading browser session…' : session.needsVerification ? 'Verify your Clerk email to use Composer.' : local ? 'Local operator session unavailable. Reopen the native Hub launcher.' : 'Sign in to Composer to read your owner-scoped fleet.'}
          {!local && <Button variant="outline" onClick={() => session.openSignIn()}>Sign in to Composer</Button>}
        </div>}
        {!local && authSubject && <Button variant="outline" onClick={() => session.openUserProfile()}>Check Composer account</Button>}
        <p className="text-xs text-muted-foreground">Reported role and configured products are not enrollment, recent presence, or command authority. Local signed receipt access does not grant cloud workspace membership. HCC command authority remains separately enforced.</p>
      </CardContent></Card>
      {Object.entries(readErrors).map(([name, message]) => <p role="alert" key={name} className="mb-3 text-sm">{name}: {message}</p>)}
      {authFailure && (
        <Card className="mb-6 border-amber-500/40 bg-amber-500/5">
          <CardContent className="p-5 flex gap-3">
            <KeyRound className="w-5 h-5 text-amber-500 shrink-0" />
            <div>
                <div className="font-semibold">Verified workspace access required</div>
              <p className="text-sm text-muted-foreground mt-1">
                  {fleetReadFailure(error)} Workspace HCC status requires active Clerk membership. Local Hub identity does not grant that membership. Command dispatch, cancellation, and alert acknowledgment require the workspace superuser role.
              </p>
               {!local && error?.status === 401 && <Button variant="outline" onClick={() => session.openSignIn()}>Reconnect Composer session</Button>}
            </div>
          </CardContent>
        </Card>
      )}

      {error && !authFailure && (
        <Card className="mb-6 border-destructive/40 bg-destructive/5">
          <CardContent className="p-5 flex gap-3">
            <XCircle className="w-5 h-5 text-destructive shrink-0" />
            <div>
              <div className="font-semibold">Fleet service unavailable</div>
              <p className="text-sm text-muted-foreground mt-1">{error.message}</p>
            </div>
          </CardContent>
        </Card>
      )}

      <p className="mb-2 text-xs text-muted-foreground">
        Workspace HCC fleet snapshot · legacy operational presence from shared-bearer heartbeats; not signed device identity.
      </p>
      <div className="grid grid-cols-2 lg:grid-cols-5 gap-3 mb-6">
        {([
           ['Fleet score', snapshot ? `${snapshot.fleetScore}/100` : '—', ShieldCheck],
           ['Registered', snapshot?.total ?? '—', Server],
           ['Online', snapshot?.online ?? '—', Wifi],
           ['Stale', snapshot?.stale ?? '—', AlertTriangle],
           ['Offline', snapshot?.dead ?? '—', WifiOff],
        ] as Array<[string, string | number, LucideIcon]>).map(([label, value, Icon]) => (
          <Card key={String(label)} className="glass-panel">
            <CardContent className="p-4">
              <div className="flex justify-between items-start">
                <div>
                  <div className="text-2xl font-bold tabular-nums">{String(value)}</div>
                  <div className="text-xs text-muted-foreground mt-1">{String(label)}</div>
                </div>
                <Icon className="w-4 h-4 text-muted-foreground" />
              </div>
            </CardContent>
          </Card>
        ))}
      </div>

      <Card className="mb-6 border-dashed">
        <CardHeader className="pb-3">
          <CardTitle className="text-base">Pi role boundaries &amp; evidence alignment</CardTitle>
          <p className="text-xs text-muted-foreground">
            Workspace HCC presence above is legacy shared-bearer operational telemetry. It is not device-signed identity,
            and these workspace counts never include another workspace’s nodes.
          </p>
        </CardHeader>
        <CardContent className="grid gap-3 md:grid-cols-3">
          <div className="rounded-md border p-3">
            <div className="font-semibold text-sm">Pi 1 · Sovereign Pi</div>
            <p className="mt-1 text-xs text-muted-foreground">
              Owner-bound signed receipts matching this reported role: {signedFleet ? roleSignedCount(/sovereign|pi[- ]?1/i) : 'unavailable'}.
              Workspace operational presence is shown separately above.
            </p>
          </div>
          <div className="rounded-md border p-3">
            <div className="font-semibold text-sm">Pi 2 · Pen Testing Pi</div>
            <p className="mt-1 text-xs text-muted-foreground">
              Owner-bound signed receipts matching this reported role: {signedFleet ? roleSignedCount(/pentest|pen[- ]?test|pi[- ]?2/i) : 'unavailable'}.
              A heartbeat is not campaign authorization.
            </p>
          </div>
          <div className="rounded-md border border-amber-500/30 bg-amber-500/5 p-3">
            <div className="font-semibold text-sm">Pi 3 · Dedicated SpiderClaw collector</div>
            <p className="mt-1 text-xs text-muted-foreground">
              {signedFleet
                ? `Owner-bound signed receipts matching a reported collector role: ${roleSignedCount(/spiderclaw|collector/i)}.`
                : 'Owner-bound role evidence is unavailable.'}
              {' '}Collector adapter and governed-action owner binding are unsupported here; this role remains visible as a gap.
              This page does not issue a Pi 3 enrollment or infer installation.
            </p>
          </div>
          <div className="md:col-span-3 rounded-md border bg-muted/30 p-3 text-xs text-muted-foreground">
            <span className="font-semibold text-foreground">Installation evidence:</span> use the existing
            {' '}<a className="text-accent underline" href="/sovereign-wl-composer/setup">authorized installation receipt feed</a>.
            A verified receipt reports a signed installation claim and release binding; it does not prove physical presence,
            current runtime enforcement, or hardware location.
          </div>
        </CardContent>
      </Card>

      <Card className="mb-6 glass-panel">
        <CardHeader className="pb-3">
          <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <CardTitle className="text-base flex items-center gap-2">
                <Activity className="w-4 h-4 text-accent" />
                 Owner-scoped signed Pi telemetry
              </CardTitle>
              <p className="mt-1 text-xs text-muted-foreground">
                 Signed receipt observations for the authenticated Pi owner. This view is separate from {config.organizationName}'s
                 workspace command fleet ({wlId}); it requires owner-bound Ed25519 receipts with fresh issuance and receipt times,
                 and does not prove physical location or LAN adjacency.
              </p>
            </div>
             <div className="flex items-center gap-2">
               <Badge variant={signedCounts.recent > 0 ? 'success' : 'outline'}>
                 {signedFleet ? `${signedCounts.recent}/${signedCounts.total} fresh` : 'Unavailable'}
               </Badge>
               <Button variant="outline" size="sm" onClick={() => void loadSignedFleet()}>
                 <RefreshCw className="w-3 h-3 mr-2" /> Retry receipts
               </Button>
             </div>
          </div>
        </CardHeader>
        <CardContent className="pt-0">
          {signedFleet && (
            <div className="mb-3 flex flex-wrap gap-2 text-xs" data-testid="signed-fleet-counts">
              <Badge variant="outline">Owner-bound keys: {signedCounts.total}</Badge>
              <Badge variant="success">Fresh signed receipts: {signedCounts.recent}</Badge>
              <Badge variant={signedCounts.stale > 0 ? 'warning' : 'outline'}>Stale / freshness gap: {signedCounts.stale}</Badge>
              <Badge variant="outline">Enrolled, no verified receipt: {signedCounts.enrolled}</Badge>
              <Badge variant="outline">Revoked: {signedNodes.filter(n => n.status === 'revoked').length}</Badge>
              <span className="self-center text-muted-foreground">
                Receipt window: {signedFleet.freshnessSeconds}s · captured {relativeTime(signedFleet.capturedAt)}
              </span>
            </div>
          )}
          <div className="divide-y rounded-md border">
            {(signedFleet?.nodes ?? []).map((node) => {
              const live = node.status === 'online';
              const role = node.role?.toLowerCase();
              const roleLabel = role === 'host' ? 'Reported host' : role === 'client' ? 'Reported client' : 'Role not reported';
              return (
                <div key={`${node.nodeId}:${node.keyId}`} className="flex flex-col gap-1 px-3 py-2.5 sm:flex-row sm:items-center">
                  <div className="flex min-w-0 flex-1 items-center gap-2">
                    <span className={`h-2 w-2 shrink-0 rounded-full ${live ? 'bg-emerald-400 shadow-[0_0_7px_#34d399]' : 'bg-muted-foreground/30'}`} />
                    <span className="truncate text-sm font-medium">{node.payload?.label || node.payload?.hostname || node.nodeId}</span>
                    <Badge variant="outline" className="text-[9px]">{roleLabel}</Badge>
                  </div>
                  <div className="flex flex-wrap items-center gap-2 pl-4 text-[10px] font-mono text-muted-foreground sm:pl-0">
                    <span>reported ID: {node.nodeId}</span>
                    <span>· signature verified {relativeTime(node.lastVerifiedAt)}</span>
                    <span>· server received {relativeTime(node.lastReceivedAt)}</span>
                    <span>· signed issue {relativeTime(node.lastIssuedAt)}</span>
                    <Badge variant={live ? 'success' : 'outline'} className="text-[9px]">
                      {signedReceiptStatusLabel(node.status)}
                    </Badge>
                    {!node.lastReceivedAt && node.status !== 'enrolled' && (
                      <Badge variant="warning" className="text-[9px]">Receipt freshness gap</Badge>
                    )}
                  </div>
                </div>
              );
            })}
            {signedFleet && signedFleet.nodes.length === 0 && (
              <div className="px-3 py-4 text-sm text-muted-foreground">No active signed Pi keys belong to this owner yet. This does not scan the local network.</div>
            )}
            {!signedFleet && (
              <div role="alert" className="flex flex-wrap items-center justify-between gap-3 px-3 py-4 text-sm text-muted-foreground">
                <span>{!authSubject ? 'Owner session required for this source; use the access controls above.' : signedFleetError || 'Loading owner-scoped signed telemetry…'}</span>
                <Button variant="outline" size="sm" onClick={() => void loadSignedFleet()}>Retry owner-scoped receipts</Button>
              </div>
            )}
          </div>
          <div className="mt-4 border-t pt-4 text-xs text-muted-foreground space-y-2">
            <p>Cloud receipts are not LAN discovery. For nearby devices before enrollment, open <a className="text-accent underline" href="/guardianposse-grid/pi-fleet">Pi Fleet on the installed Mac Hub</a> and use its local nearby view. Nearby names do not authorize enrollment.</p>
            <p>For the governed demonstration and fleet workflow, visit the <a className="text-accent underline" href="/guardianposse-grid/pi-fleet">Grid Pi Fleet demo &amp; governance</a>. The lightweight Pi viewer binds to the Pi's localhost, not the LAN: SSH into an independently confirmed Pi with local forwarding (<code className="font-mono">ssh -L 8765:127.0.0.1:8765 user@CONFIRMED_PI_IP</code>), then open <code className="font-mono">http://localhost:8765/</code> on your Mac. Replace 8765 with its configured port. These are manual instructions, not a verified address or connection.</p>
          </div>
        </CardContent>
      </Card>

      <div className="flex gap-1 border-b mb-5">
        {(['fleet', 'audit', 'enroll'] as const).map((item) => (
          <button
            key={item}
            onClick={() => setTab(item)}
            className={`px-4 py-2 text-sm capitalize border-b-2 -mb-px ${
              tab === item ? 'border-accent text-foreground' : 'border-transparent text-muted-foreground hover:text-foreground'
            }`}
          >
            {item === 'audit' ? `Command receipts (${audit.length})` : item === 'enroll' ? 'Enroll / rotate' : `Live fleet (${snapshot?.total ?? 0})`}
          </button>
        ))}
      </div>

      {tab === 'fleet' && (
        <div className="grid grid-cols-1 xl:grid-cols-[minmax(0,1fr)_340px] gap-6">
          <div>
            <div className="flex flex-col sm:flex-row gap-3 mb-4">
              <div className="relative flex-1">
                <Search className="w-4 h-4 absolute left-3 top-2.5 text-muted-foreground" />
                <input
                  value={search}
                  onChange={(event) => setSearch(event.target.value)}
                  placeholder="Search node, hostname, or IP"
                  className="w-full h-9 rounded-md border bg-background pl-9 pr-3 text-sm"
                />
              </div>
              <div className="flex rounded-md border overflow-hidden">
                {(['all', 'online', 'stale', 'dead'] as const).map((item) => (
                  <button
                    key={item}
                    onClick={() => setHealthFilter(item)}
                    className={`px-3 text-xs capitalize ${healthFilter === item ? 'bg-secondary text-foreground' : 'text-muted-foreground'}`}
                  >
                    {item}
                  </button>
                ))}
              </div>
            </div>

            {loading && !snapshot ? (
              <div className="py-20 flex justify-center text-muted-foreground"><Loader2 className="w-6 h-6 animate-spin" /></div>
            ) : filteredNodes.length === 0 ? (
              <Card>
                <CardContent className="py-16 text-center">
                  <Server className="w-9 h-9 mx-auto text-muted-foreground/30 mb-3" />
                  <div className="font-medium">{!snapshot ? 'Workspace fleet not available' : snapshot.total ? 'No nodes match this filter' : 'No operational nodes returned by this workspace source'}</div>
                  <p className="text-sm text-muted-foreground mt-1">
                    {snapshot?.total ? 'Change the filter or search query.' : 'Check the selected source and workspace access. This is not evidence that the Mac Hub enrollment is missing; do not rotate or re-enroll to fix a connection.'}
                  </p>
                </CardContent>
              </Card>
            ) : (
              <div className="space-y-3">
                {filteredNodes.map((node) => {
                  const open = expanded === node.node_id;
                  return (
                    <Card key={node.node_id} className={node.health === 'online' ? 'border-emerald-500/25' : node.health === 'stale' ? 'border-amber-500/25' : ''}>
                      <CardContent className="p-0">
                        <button className="w-full text-left p-4" onClick={() => setExpanded(open ? null : node.node_id)}>
                          <div className="flex items-center gap-3">
                            <span className={`w-2.5 h-2.5 rounded-full ${node.health === 'online' ? 'bg-emerald-500' : node.health === 'stale' ? 'bg-amber-500' : 'bg-destructive'}`} />
                            <div className="flex-1 min-w-0">
                              <div className="flex gap-2 items-center flex-wrap">
                                <span className="font-semibold font-mono truncate">{node.hostname || node.node_id}</span>
                                <Badge variant="outline" className="capitalize">{node.health}</Badge>
                                {node.arc_enrolled && <Badge variant="outline">ARC shared-bearer enrolled</Badge>}
                                {node.pending_cmds > 0 && <Badge variant="warning">{node.pending_cmds} pending</Badge>}
                              </div>
                              <div className="text-xs text-muted-foreground mt-1 flex gap-3 flex-wrap">
                                <span>{node.node_id}</span>
                                {node.ip_addr && <span>{node.ip_addr}</span>}
                                <span>Operational beacon {relativeTime(node.last_check_at)}</span>
                                <span>Score {node.health_score}</span>
                              </div>
                            </div>
                            {open ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
                          </div>
                        </button>
                        {open && (
                          <div className="border-t p-4 bg-secondary/10">
                            <div className="grid grid-cols-2 md:grid-cols-4 gap-3 text-xs mb-4">
                              {[
                                ['Workspace', node.wl_id ?? '—'], ['Current version', node.current_version ?? '—'],
                                ['Target version', node.target_version ?? '—'], ['Last acknowledgment', relativeTime(node.last_ack_at)],
                              ].map(([label, value]) => (
                                <div key={label}><div className="text-muted-foreground mb-1">{label}</div><div className="font-mono">{value}</div></div>
                              ))}
                            </div>
                            <div className="flex flex-wrap gap-2">
                              {(Object.keys(commandLabels) as CommandType[]).map((type) => {
                                const key = `${node.node_id}:${type}`;
                                return (
                                  <Button key={type} variant={type === 'restart' ? 'destructive' : 'outline'} size="sm"
                                    disabled={!node.arc_enrolled || busyCommand === key}
                                    onClick={() => void issueCommand(node.node_id, type)}>
                                    {busyCommand === key ? <Loader2 className="w-3 h-3 mr-2 animate-spin" /> : type === 'restart' ? <RotateCcw className="w-3 h-3 mr-2" /> : <Terminal className="w-3 h-3 mr-2" />}
                                    {commandLabels[type]}
                                  </Button>
                                );
                              })}
                            </div>
                            {!node.arc_enrolled && <p className="text-xs text-amber-500 mt-3">Commands remain disabled until ARC enrollment is complete.</p>}
                            <p className="mt-3 text-xs text-muted-foreground">
                              This HCC last-seen value is legacy operational presence, not a node-signed receipt or proof of physical installation.
                            </p>
                            {Object.entries(feedback).filter(([key]) => key.startsWith(`${node.node_id}:`)).map(([key, value]) => (
                              value && <div key={key} className="text-xs font-mono text-muted-foreground mt-2">{key.split(':').at(-1)}: {value}</div>
                            ))}
                          </div>
                        )}
                      </CardContent>
                    </Card>
                  );
                })}
              </div>
            )}
          </div>

          <Card className="h-fit">
            <CardHeader><CardTitle className="text-base flex items-center gap-2"><AlertTriangle className="w-4 h-4" /> Open alerts</CardTitle></CardHeader>
            <CardContent className="space-y-3">
              {alerts.length === 0 ? <p className="text-sm text-muted-foreground">No open alerts for this workspace.</p> : alerts.map((alert) => (
                <div key={alert.id} className="border rounded-md p-3">
                  <div className="flex justify-between gap-2">
                    <Badge variant={alert.severity === 'critical' ? 'destructive' : 'warning'}>{alert.severity}</Badge>
                    <span className="text-[11px] text-muted-foreground">{relativeTime(alert.ts)}</span>
                  </div>
                  <div className="font-mono text-xs mt-2">{alert.node_id}</div>
                  <p className="text-sm mt-1">{alert.message}</p>
                  <Button variant="ghost" size="sm" className="mt-2 -ml-2" onClick={() => void acknowledgeAlert(alert.id)}>
                    <Check className="w-3 h-3 mr-2" /> Acknowledge
                  </Button>
                </div>
              ))}
            </CardContent>
          </Card>
        </div>
      )}

      {tab === 'audit' && (
        <Card>
          <CardHeader>
            <CardTitle className="text-base">Legacy HCC command lifecycle audit</CardTitle>
            <p className="text-xs text-muted-foreground">
              The Hub CRTA seal and challenge-HMAC acknowledgement are legacy shared-bearer command evidence,
              not an owner-bound Ed25519 node receipt.
            </p>
          </CardHeader>
          <CardContent>
            {audit.length === 0 ? <p className="text-sm text-muted-foreground">No commands have been issued for this workspace.</p> : (
              <div className="overflow-x-auto">
                <table className="w-full text-sm">
                  <thead><tr className="border-b text-left text-xs text-muted-foreground">
                    <th className="py-2 pr-4">Node</th><th className="py-2 pr-4">Command</th><th className="py-2 pr-4">State</th>
                    <th className="py-2 pr-4">Issued</th><th className="py-2">Hub CRTA seal</th>
                  </tr></thead>
                  <tbody>{audit.map((item) => (
                    <tr key={item.id} className="border-b last:border-0">
                      <td className="py-3 pr-4 font-mono text-xs">{item.node_id}</td>
                      <td className="py-3 pr-4 capitalize">{item.command_type}</td>
                      <td className="py-3 pr-4"><Badge variant={item.status === 'acked' ? 'success' : item.status === 'failed' ? 'destructive' : 'outline'}>{item.status}</Badge></td>
                      <td className="py-3 pr-4 text-muted-foreground">{relativeTime(item.issued_at)}</td>
                      <td className="py-3 font-mono text-xs">{item.crta_cr ?? 'pending'}</td>
                    </tr>
                  ))}</tbody>
                </table>
              </div>
            )}
          </CardContent>
        </Card>
      )}

      {tab === 'enroll' && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <Card>
            <CardHeader><CardTitle className="text-base flex items-center gap-2"><Cpu className="w-4 h-4" /> ARC node enrollment</CardTitle></CardHeader>
            <CardContent className="space-y-4">
              <p className="text-sm text-muted-foreground">
                Issue a legacy shared-bearer HMAC credential for a pre-existing workspace node in <span className="font-mono text-foreground">{wlId}</span>.
                This is operational command-channel enrollment, not a node-signed Ed25519 identity or physical-installation receipt.
                Do not use it to enroll the dedicated Pi 3 SpiderClaw collector: its owner-bound adapter is unsupported here.
              </p>
              <div>
                <label className="text-xs text-muted-foreground">Node ID</label>
                <input value={enrollNodeId} onChange={(event) => setEnrollNodeId(event.target.value)}
                  placeholder="existing-workspace-node-id" className="w-full h-10 mt-1 rounded-md border bg-background px-3 font-mono text-sm" />
              </div>
              <label className="flex items-start gap-3 border rounded-md p-3">
                <input type="checkbox" checked={forceReenroll} onChange={(event) => setForceReenroll(event.target.checked)} className="mt-1" />
                <span><span className="text-sm font-medium">Rotate an existing node credential</span>
                  <span className="block text-xs text-muted-foreground mt-1">Invalidates the credential currently installed on that Pi.</span></span>
              </label>
              {enrollError && <div className="text-sm text-destructive">{enrollError}</div>}
              <Button onClick={() => void enrollNode()} disabled={enrolling || !enrollNodeId.trim()}>
                {enrolling && <Loader2 className="w-4 h-4 mr-2 animate-spin" />}
                {forceReenroll ? 'Rotate credential' : 'Enroll node'}
              </Button>
            </CardContent>
          </Card>

          <Card className={oneTimeSecret ? 'border-amber-500/40' : ''}>
            <CardHeader><CardTitle className="text-base flex items-center gap-2"><KeyRound className="w-4 h-4" /> One-time delivery</CardTitle></CardHeader>
            <CardContent>
              {!oneTimeSecret ? <p className="text-sm text-muted-foreground">The node credential appears here once, immediately after successful enrollment.</p> : (
                <div className="space-y-4">
                  <div className="flex gap-2 text-sm text-amber-500"><AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
                    Store this on {oneTimeSecret.nodeId} now. It cannot be retrieved again.</div>
                  <div className="rounded-md border bg-background p-3 font-mono text-xs break-all">NODE_ARC_SECRET={oneTimeSecret.secret}</div>
                  <Button variant="outline" onClick={() => void copySecret()}>
                    {copied ? <Check className="w-4 h-4 mr-2" /> : <Copy className="w-4 h-4 mr-2" />} {copied ? 'Copied' : 'Copy environment entry'}
                  </Button>
                  <p className="text-xs text-muted-foreground">
                    Install as <span className="font-mono">NODE_ARC_SECRET</span> in the Pi’s protected environment. The agent uses it to authenticate command polling and acknowledgments.
                  </p>
                </div>
              )}
            </CardContent>
          </Card>
        </div>
      )}

      <div className="mt-6 text-xs text-muted-foreground flex flex-wrap gap-x-4 gap-y-1">
        <span>Clerk workspace membership</span><span>5-second live refresh</span><span>Per-node shared-bearer HMAC channel</span>
        <span>CRTA command receipts</span>{lastRefresh && <span>Updated {relativeTime(lastRefresh.toISOString())}</span>}
      </div>
    </div>
  );
}