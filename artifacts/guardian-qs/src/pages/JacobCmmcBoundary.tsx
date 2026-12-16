import { useLayoutEffect, useMemo, useRef, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Link, useLocation, useSearch } from "wouter";
import { ArrowLeft, ArrowRight, CircleAlert, Download, Lock, RefreshCw, ShieldOff, Trash2 } from "lucide-react";
import {
  useGetJacobCmmcWorkspace, getGetJacobCmmcWorkspaceQueryKey,
  useCommandJacobCmmcWorkspace, commandJacobCmmcWorkspace,
  useGetJacobRelease, getGetJacobReleaseQueryKey,
} from "@workspace/api-client-react";
import { JacobIdentity } from "@workspace/brand-tokens/JacobIdentity";
import SiteMeta from "@/components/SiteMeta";
import { useAuth } from "@/lib/authContext";
import { getApiBase, apiHeaders } from "@/lib/api";
import "./JacobEntry.css";
import "./JacobCmmcBoundary.css";

/* Shapes mirror the server boundary view. Reference only; no server import. */
const SOURCES = ["synthetic-boundary", "api-runtime-posture", "installed-hub", "pentesting-pi"] as const;
type Source = typeof SOURCES[number];
const KINDS = ["jacob-desktop", "hub", "firewall", "router", "pentesting-pi"] as const;
const ZONES = ["management", "assessment", "restricted-proposed", "cloud-control"] as const;
const IFACES = ["unknown", "lan", "wan", "management", "loopback"] as const;
const PROTOCOLS = ["https", "direct-mtls", "loopback"] as const;
const PURPOSES = ["non-cui-evidence", "identity-control", "assessment-management"] as const;
const RATIONALES = ["checked-source-and-scope", "source-unavailable", "wrong-scope", "needs-independent-validation"] as const;
type Classification = "synthetic" | "approved-non-cui";
type Asset = { id: string; kind: typeof KINDS[number]; zone: typeof ZONES[number]; interface: typeof IFACES[number]; provenance: string; updatedAt: string };
type Flow = { id: string; from: string; to: string; protocol: typeof PROTOCOLS[number]; purpose: typeof PURPOSES[number]; allowed: boolean; enforcement: string; updatedAt: string };
type Observation = { enclaveProcess: boolean; egressGuardInstalled: boolean; fipsModeActive: boolean; validatedCrypto: false; directMtls: string; organizationApproval: string };
type Collection = { id: string; source: Source; classification: Classification; at: string; state: "collected" | "blocked"; reason: string; observation: Observation | null; controls: string[]; review: { decision: "reviewed" | "rejected"; rationale: string; at: string } | null };
type Workspace = { projectId: number; revision: number; configuration: { scope: string; sources: Source[]; classification: Classification; approvedAt: string } | null; assets: Asset[]; flows: Flow[]; collections: Collection[]; history: { at: string; operation: string; recordId: string | null; command?: Record<string, unknown> }[] };
type View = { workspace: Workspace; cuiTransfer: { allowed: false; reason: string }; install: { state: string; href: string }; sourceBasis: { baseline: string; locator: string; assessment: string }; missingSources: string[]; projection?: unknown };
type ProjectRow = { id: number; name?: string; status?: string };

const SOURCE_LABEL: Record<Source, string> = {
  "synthetic-boundary": "Synthetic boundary fixture",
  "api-runtime-posture": "API host runtime posture",
  "installed-hub": "Installed Hub local reader",
  "pentesting-pi": "Pentesting Pi observation",
};
const UNAVAILABLE: Partial<Record<Source, string>> = {
  "installed-hub": "Unavailable. No approved local reader is connected. Collection records a blocked entry, not evidence.",
  "pentesting-pi": "Unavailable. No project-bound observation adapter is connected. The Pi is a separate assessment device with no scan authority here.",
};
const ERR: Record<string, string> = {
  workspace_changed_reload_before_retry: "Someone changed this workspace. Reload, check the latest state, then retry.",
  scope_and_classification_approval_required: "Approve scope and classification first, with the same classification.",
  synthetic_scope_cannot_collect_live_sources: "Synthetic scope can only use the synthetic fixture.",
  source_not_approved: "That source is not in the approved scope.",
  flow_assets_not_in_workspace: "Both ends of a flow must be different assets in this workspace.",
  reviewed_collected_projection_required: "Only a reviewed, collected entry can be exported.",
  observation_stale_recollect_and_review: "Older than 15 minutes. Collect again and review before export.",
  classification_mismatch: "Classification does not match the record.",
  request_id_reused_with_different_command: "Request conflict. Reload before retrying.",
};
const MAX_AGE = 15 * 60_000;

class HttpError extends Error { constructor(public status: number, m: string) { super(m); } }
async function getProjects(): Promise<ProjectRow[]> {
  const res = await fetch(`${getApiBase()}/api/projects`, { headers: apiHeaders(), credentials: "include" });
  if (!res.ok) throw new HttpError(res.status, res.status === 401 ? "Your session is no longer authorized." : `Request failed (${res.status}).`);
  const rows: unknown = await res.json();
  if (!Array.isArray(rows) || rows.some(p => !p || !Number.isSafeInteger(p.id) || p.id <= 0)) throw new Error("Project list unavailable: unexpected server response.");
  return rows as ProjectRow[];
}
const statusOf = (e: unknown) => (e && typeof e === "object" && "status" in e && typeof (e as { status: unknown }).status === "number") ? (e as { status: number }).status : 0;
function codeOf(e: unknown): string {
  const d = e && typeof e === "object" && "data" in e ? (e as { data: unknown }).data : null;
  if (d && typeof d === "object") { const v = (d as Record<string, unknown>).error ?? (d as Record<string, unknown>).code; if (typeof v === "string") return v; }
  return "";
}
function describe(e: unknown) {
  const s = statusOf(e), c = codeOf(e);
  if (ERR[c]) return ERR[c];
  if (s === 401) return "Session no longer authorized. Sign in again.";
  if (s === 403) return "Denied for this project, identity, destination or classification.";
  if (s === 409) return "Workspace changed. Reload before retrying.";
  return e instanceof Error ? e.message : "Request failed.";
}
const fmt = (s: string) => { const d = new Date(s); return Number.isNaN(d.getTime()) ? s : d.toLocaleString(); };
const short = (id: string) => id.slice(0, 8);

type Busy = null | string;
type Notice = { tone: "ok" | "err" | "warn"; text: string } | null;

export default function JacobCmmcBoundary() {
  const auth = useAuth();
  const qc = useQueryClient();
  const [, navigate] = useLocation();
  const requested = new URLSearchParams(useSearch()).get("project");
  const ready = auth.isSignedIn && auth.apiSessionStatus === "ready" && !!auth.userId;
  const identity = [auth.userId ?? null, auth.authSource ?? null, auth.apiSessionEpoch ?? null] as const;
  const identityKey = JSON.stringify(identity);

  const projectsQ = useQuery<ProjectRow[]>({ queryKey: ["jacob", "projects", ...identity], queryFn: getProjects, enabled: ready, retry: false, staleTime: 0, refetchInterval: 30_000 });
  const projects = useMemo(() => ready && projectsQ.isSuccess && !projectsQ.isError ? projectsQ.data : [], [ready, projectsQ.isSuccess, projectsQ.isError, projectsQ.data]);
  const selected = requested ? projects.find(p => String(p.id) === requested) ?? null : null;
  const pid = selected?.id ?? 0;
  const scopeKey = `${identityKey}|${pid}`;
  const scopeRef = useRef(scopeKey);
  const abortRef = useRef<AbortController | null>(null);
  const requestContexts = useRef(new Map<string, { signal: AbortSignal; headers: Record<string, string> }>());
  useLayoutEffect(() => {
    scopeRef.current = scopeKey;
    return () => { abortRef.current?.abort(); abortRef.current = null; };
  }, [scopeKey]);

  const wsKey = [...getGetJacobCmmcWorkspaceQueryKey(pid), ...identity];
  const wsQ = useGetJacobCmmcWorkspace(pid, { query: { queryKey: wsKey, enabled: ready && pid > 0, retry: false, staleTime: 0 }, request: { headers: apiHeaders() } });
  const view = ready && pid > 0 && wsQ.isSuccess && !wsQ.isError ? wsQ.data as unknown as View : undefined;
  const ws = view?.workspace && view.workspace.projectId === pid ? view.workspace : undefined;
  const releaseQ = useGetJacobRelease(undefined, { query: { queryKey: getGetJacobReleaseQueryKey(), retry: false } });

  const [busy, setBusy] = useState<Busy>(null);
  const [notice, setNotice] = useState<Notice>(null);
  const [uncertain, setUncertain] = useState(false);
  const [noticeScope, setNoticeScope] = useState(scopeKey);
  if (noticeScope !== scopeKey) { setNoticeScope(scopeKey); setNotice(null); setUncertain(false); setBusy(null); }

  const mut = useCommandJacobCmmcWorkspace({ mutation: { retry: false,
    mutationFn: ({ projectId, data }) => {
      const context = requestContexts.current.get(data.requestId);
      if (!context || context.signal.aborted) throw new DOMException("Request scope changed", "AbortError");
      return commandJacobCmmcWorkspace(projectId, data, context);
    } } });

  async function run(label: string, cmd: Record<string, unknown>, destination: "project-store" | "approved-download" = "project-store"): Promise<View | null> {
    if (!ws || busy || uncertain) return null;
    const classification = (cmd.classification as Classification | undefined) ?? ws.configuration?.classification ?? "synthetic";
    const mine = scopeKey;
    abortRef.current?.abort();
    const ctrl = new AbortController(); abortRef.current = ctrl;
    const requestId = crypto.randomUUID();
    requestContexts.current.set(requestId, { signal: ctrl.signal, headers: apiHeaders() });
    setBusy(label); setNotice(null);
    try {
      const out = await mut.mutateAsync({ projectId: pid, data: { ...cmd, revision: ws.revision, requestId, classification, destination } as never });
      if (scopeRef.current !== mine || ctrl.signal.aborted) return null;
      const v = out as unknown as View;
      if (v?.workspace?.projectId === pid) qc.setQueryData(wsKey, { ...v, projection: undefined });
      qc.invalidateQueries({ queryKey: getGetJacobCmmcWorkspaceQueryKey(pid) });
      setNotice({ tone: "ok", text: `${label}: saved at revision ${v?.workspace?.revision ?? "?"}.` });
      return v;
    } catch (e) {
      if (scopeRef.current !== mine || ctrl.signal.aborted) return null;
      const s = statusOf(e);
      qc.invalidateQueries({ queryKey: getGetJacobCmmcWorkspaceQueryKey(pid) });
      if (s === 0 || s >= 500) {
        setUncertain(true);
        setNotice({ tone: "warn", text: `${label}: commit not confirmed. Reload the workspace before trying again. Nothing will be retried automatically.` });
      } else setNotice({ tone: "err", text: `${label}: ${describe(e)}` });
      return null;
    } finally {
      requestContexts.current.delete(requestId);
      if (scopeRef.current === mine) setBusy(null);
    }
  }
  async function reload() {
    const mine = scopeKey;
    const r = await wsQ.refetch();
    if (scopeRef.current !== mine) return;
    if (r.isSuccess) { setUncertain(false); setNotice({ tone: "ok", text: "Reloaded the latest saved workspace." }); }
  }

  const locked = !ws || !!busy || uncertain;
  const select = (id: number | null) => navigate(id === null ? "/cmmc-desktop-boundary" : `/cmmc-desktop-boundary?project=${id}`, { replace: true });

  return (
    <div className="jx jcb" data-testid="page-cmmc-boundary">
      <SiteMeta title="Jacob | CMMC desktop boundary" description="Propose a non-CUI desktop boundary, collect approved inputs and keep human review separate from assessment." path="/cmmc-desktop-boundary" />
      <header className="jcb-hero">
        <JacobIdentity size={56} className="jcb-hero__mark" data-testid="img-cmmc-jacob" />
        <div>
          <p className="jx-eyebrow">Jacob · CMMC desktop boundary</p>
          <h1 className="jx-title">Propose. Collect. Review. Export.</h1>
          <p className="jx-lede">Jacob keeps three things apart: what you propose, what a machine observed, and what an assessor decides. Only the last one is assessment, and Jacob never makes it.</p>
          <p className="jx-muted">Engineering AI tools for the field. Approved inputs. Organized evidence. Human-led CMMC readiness.</p>
          <ol className="jcb-flow" aria-label="Boundary steps">
            {["Approve scope", "Propose assets and flows", "Collect an approved source", "Review", "Export projection"].map((s, i) => <li key={s}><span>{String(i + 1).padStart(2, "0")}</span>{s}</li>)}
          </ol>
        </div>
        <Link href={selected ? `/jacob?project=${selected.id}` : "/jacob"} className="jx-btn jcb-back" data-testid="link-back-jacob"><ArrowLeft size={14} aria-hidden="true" /> Jacob</Link>
      </header>

      <section className="jcb-deny" aria-labelledby="jcb-deny-h" data-testid="panel-cui-denied">
        <ShieldOff aria-hidden="true" className="jx-ico" />
        <div>
          <h2 id="jcb-deny-h">CUI denied</h2>
          <p>This workspace accepts synthetic or approved non-CUI data only. No files, URLs, free text or scan commands. Cloud sign-in confirms who you are; it is not custody of raw data. Validated cryptography, directly observed mTLS, zero egress and organizational approval are <strong>not established</strong>.</p>
        </div>
      </section>

      {!auth.isLoaded || (auth.isSignedIn && auth.apiSessionStatus === "loading") ? (
        <section className="jx-card" aria-busy="true" data-testid="status-session-loading"><div className="jx-skel w60" /><div className="jx-skel w40" /></section>
      ) : !auth.isSignedIn ? (
        <section className="jx-card jx-onboard" data-testid="panel-signin">
          <Lock className="jx-ico" aria-hidden="true" />
          <div><h2>Sign in to open a boundary workspace</h2><p>Workspaces belong to a project your account is authorized for.</p>
            <button type="button" className="jx-btn jx-btn--primary" onClick={() => auth.requestSignIn?.()} disabled={!auth.requestSignIn}>Sign in <ArrowRight size={15} aria-hidden="true" /></button></div>
        </section>
      ) : auth.apiSessionStatus === "error" ? (
        <section className="jx-card jx-alert" role="alert" data-testid="status-session-error">
          <CircleAlert className="jx-ico" aria-hidden="true" />
          <div><h2>API session unavailable</h2><p>No workspace data is loaded.</p>
            {auth.reconnectApiSession && <button type="button" className="jx-btn" onClick={() => auth.reconnectApiSession?.()}><RefreshCw size={14} aria-hidden="true" /> Reconnect</button>}</div>
        </section>
      ) : (
        <div className="jcb-grid">
          <aside className="jx-card" aria-labelledby="jcb-proj-h">
            <h2 id="jcb-proj-h" className="jx-card__title">Project</h2>
            {projectsQ.isLoading ? <div aria-busy="true">{[0, 1].map(i => <div key={i} className="jx-skel row" />)}</div>
              : projectsQ.isError ? <div role="alert" className="jx-inline-error" data-testid="status-cmmc-projects-error"><p>{describe(projectsQ.error)}</p><button type="button" className="jx-btn" onClick={() => projectsQ.refetch()}><RefreshCw size={14} aria-hidden="true" /> Retry</button></div>
              : projects.length === 0 ? <p className="jx-muted">No projects are assigned to this account. Create one in <Link href="/jacob">Jacob</Link>.</p>
              : <ul className="jx-plist" role="list">{projects.map(p => (
                  <li key={p.id}><button type="button" className="jx-prow" aria-pressed={p.id === pid} onClick={() => select(p.id)} data-testid={`button-cmmc-project-${p.id}`}>
                    <span className="jx-prow__name">{p.name || `Project ${p.id}`}</span><span className="jx-prow__meta">#{p.id}</span></button></li>))}</ul>}
            {requested && projectsQ.isSuccess && !selected && <p className="jx-inline-error" role="status">Project {requested} is not in your authorized list. <button type="button" className="jx-linkbtn" onClick={() => select(null)}>Clear</button></p>}
            <Handoffs pid={selected?.id ?? null} />
          </aside>

          <main className="jcb-main" aria-live="polite">
            {!selected ? (
              <section className="jx-card jx-empty jx-empty--tall" data-testid="status-cmmc-no-project"><h2>Choose a project</h2><p>Nothing loads or runs until you pick a server-confirmed project. Opening a workspace never configures or collects.</p></section>
            ) : wsQ.isLoading ? (
              <section className="jx-card" aria-busy="true" data-testid="status-cmmc-loading">{[0, 1, 2].map(i => <div key={i} className="jx-skel row" />)}</section>
            ) : wsQ.isError || !ws || !view ? (
              <section className="jx-card jx-alert" role="alert" data-testid="status-cmmc-error">
                <CircleAlert className="jx-ico" aria-hidden="true" />
                <div><h2>{statusOf(wsQ.error) === 403 ? "Access denied" : "Workspace unavailable"}</h2><p>{wsQ.error ? describe(wsQ.error) : "Unexpected response."} No retained data is shown.</p>
                  {statusOf(wsQ.error) === 401 ? <button type="button" className="jx-btn" onClick={() => auth.requestSignIn?.()}>Sign in again</button>
                    : <button type="button" className="jx-btn" onClick={() => wsQ.refetch()}><RefreshCw size={14} aria-hidden="true" /> Retry</button>}</div>
              </section>
            ) : (
              <>
                <div className="jcb-bar" data-testid="panel-cmmc-bar">
                  <span><strong>{selected.name || `Project ${selected.id}`}</strong> · revision <span className="jcb-mono" data-testid="text-cmmc-revision">{ws.revision}</span>{wsQ.isFetching && " · refreshing"}</span>
                  {busy && <span role="status" className="jcb-pill">{busy}…</span>}
                  <button type="button" className="jx-btn" onClick={reload} disabled={wsQ.isFetching || !!busy} data-testid="button-cmmc-reload"><RefreshCw size={14} aria-hidden="true" /> Reload</button>
                </div>
                {notice && <p className={`jcb-notice jcb-notice--${notice.tone}`} role={notice.tone === "ok" ? "status" : "alert"} data-testid="status-cmmc-notice">{notice.text}</p>}
                <ConfigureStep key={`c${scopeKey}`} ws={ws} locked={locked} run={run} />
                <TopologyStep key={`t${scopeKey}`} ws={ws} locked={locked || !ws.configuration} run={run} />
                <CollectStep key={`k${scopeKey}`} ws={ws} locked={locked || !ws.configuration} run={run} />
                <History ws={ws} />
                <Basis view={view} />
              </>
            )}
          </main>
        </div>
      )}

      <section className="jx-card" aria-labelledby="jcb-rel-h" data-testid="panel-cmmc-install">
        <h2 id="jcb-rel-h" className="jx-card__title">Install and release status</h2>
        <p className="jx-muted">Native install: pending qualification. {releaseQ.isLoading ? "Checking release…" : releaseQ.data ? <>Release <span className="jcb-mono">{releaseQ.data.releaseId}</span>, {releaseQ.data.qualification === "candidate" ? "candidate, not qualified" : releaseQ.data.qualification}.</> : "Release metadata unavailable."}</p>
        <ul className="jx-links" role="list">
          <li><Link href="/full-hub-install" data-testid="link-cmmc-install">Hub install status</Link></li>
          <li><Link href="/jacob" data-testid="link-cmmc-readiness">Desktop readiness in Jacob</Link></li>
        </ul>
      </section>
    </div>
  );
}

type Run = (label: string, cmd: Record<string, unknown>, destination?: "project-store" | "approved-download") => Promise<View | null>;

function Handoffs({ pid }: { pid: number | null }) {
  return (
    <nav aria-label="Related tools" className="jcb-hand">
      <p className="jx-eyebrow">Hand off</p>
      <Link href="/audit-evidence" className="jx-action" data-testid="link-cmmc-audit-evidence"><span>Evidence collection</span><ArrowRight size={13} aria-hidden="true" /></Link>
      <Link href="/evidence-collection-center" className="jx-action" data-testid="link-cmmc-evidence-center"><span>Map evidence requirements</span><ArrowRight size={13} aria-hidden="true" /></Link>
      <Link href="/pentest-pi" className="jx-action" data-testid="link-cmmc-pentest-pi"><span>Pentesting Pi (separate)</span><ArrowRight size={13} aria-hidden="true" /></Link>
      {pid && <Link href={`/projects/${pid}/controls`} className="jx-action" data-testid="link-cmmc-controls"><span>Project controls</span><ArrowRight size={13} aria-hidden="true" /></Link>}
    </nav>
  );
}

function Step({ n, title, children, hint }: { n: number; title: string; hint: string; children: React.ReactNode }) {
  const id = `jcb-step-${n}`;
  return <section className="jx-card jcb-step" aria-labelledby={id}><header><span className="jcb-n">{String(n).padStart(2, "0")}</span><div><h2 id={id}>{title}</h2><p className="jx-muted">{hint}</p></div></header>{children}</section>;
}

function ConfigureStep({ ws, locked, run }: { ws: Workspace; locked: boolean; run: Run }) {
  const c = ws.configuration;
  const [scope, setScope] = useState<"desktop-readiness" | "network-boundary-review">((c?.scope as never) ?? "desktop-readiness");
  const [cls, setCls] = useState<Classification>(c?.classification ?? "synthetic");
  const [src, setSrc] = useState<Source[]>(c?.sources ?? ["synthetic-boundary"]);
  const [ack, setAck] = useState(false);
  const allowed = (s: Source) => cls === "approved-non-cui" || s === "synthetic-boundary";
  const chosen = src.filter(allowed);
  return (
    <Step n={1} title="Approve scope and inputs" hint="Explicit approval. Nothing is configured on open.">
      {c && <p className="jcb-tag" data-testid="text-cmmc-config">Approved {c.scope} · {c.classification} · {c.sources.length} source{c.sources.length === 1 ? "" : "s"} · {fmt(c.approvedAt)}</p>}
      <div className="jcb-form">
        <label>Scope<select value={scope} onChange={e => setScope(e.target.value as never)} disabled={locked}><option value="desktop-readiness">Desktop readiness</option><option value="network-boundary-review">Network boundary review</option></select></label>
        <label>Classification<select value={cls} onChange={e => setCls(e.target.value as Classification)} disabled={locked}><option value="synthetic">Synthetic</option><option value="approved-non-cui">Approved non-CUI</option></select></label>
      </div>
      <fieldset className="jcb-sources" disabled={locked}>
        <legend>Approved sources</legend>
        {SOURCES.map(s => (
          <label key={s} className={allowed(s) ? "" : "is-off"}>
            <input type="checkbox" checked={chosen.includes(s)} disabled={!allowed(s)} onChange={e => setSrc(e.target.checked ? [...src, s] : src.filter(x => x !== s))} data-testid={`check-source-${s}`} />
            <span><strong>{SOURCE_LABEL[s]}</strong>{UNAVAILABLE[s] && <em>{UNAVAILABLE[s]}</em>}{!allowed(s) && <em>Needs approved non-CUI classification.</em>}</span>
          </label>
        ))}
      </fieldset>
      <label className="jcb-ack"><input type="checkbox" checked={ack} onChange={e => setAck(e.target.checked)} disabled={locked} data-testid="check-cmmc-approve" /> I approve these inputs as {cls === "synthetic" ? "synthetic" : "non-CUI"} for this project.</label>
      <button type="button" className="jx-btn jx-btn--primary" disabled={locked || !ack || chosen.length === 0}
        onClick={async () => { if (await run("Approve scope", { operation: "configure", scope, sources: chosen, approved: true, classification: cls })) setAck(false); }} data-testid="button-cmmc-configure">{c ? "Update approval" : "Approve scope"}</button>
    </Step>
  );
}

function TopologyStep({ ws, locked, run }: { ws: Workspace; locked: boolean; run: Run }) {
  const [a, setA] = useState<{ id?: string; kind: Asset["kind"]; zone: Asset["zone"]; interface: Asset["interface"] }>({ kind: "jacob-desktop", zone: "management", interface: "unknown" });
  const [f, setF] = useState<{ id?: string; from: string; to: string; protocol: Flow["protocol"]; purpose: Flow["purpose"]; allowed: boolean }>({ from: "", to: "", protocol: "https", purpose: "non-cui-evidence", allowed: false });
  const name = (id: string) => { const x = ws.assets.find(v => v.id === id); return x ? `${x.kind} ${short(x.id)}` : `missing ${short(id)}`; };
  return (
    <Step n={2} title="Propose assets and flows" hint="Operator proposals. Allowed means proposed, never firewall enforcement.">
      <div className="jcb-cols">
        <div>
          <h3 className="jx-sub">Assets ({ws.assets.length})</h3>
          {ws.assets.length === 0 ? <p className="jx-muted">No assets proposed yet.</p> : (
            <ul className="jcb-rows" role="list">{ws.assets.map(x => (
              <li key={x.id}><span><strong>{x.kind}</strong> <span className="jcb-mono">{short(x.id)}</span><br /><span className="jx-muted">{x.zone} · {x.interface} · proposed</span></span>
                <span className="jcb-row-act"><button type="button" className="jx-btn jx-btn--ghost" disabled={locked} onClick={() => setA({ id: x.id, kind: x.kind, zone: x.zone, interface: x.interface })}>Edit</button>
                  <button type="button" className="jx-btn jx-btn--ghost" aria-label={`Remove asset ${short(x.id)} and its flows`} disabled={locked} onClick={() => { if (window.confirm("Remove this asset and any flows that use it?")) run("Remove asset", { operation: "remove-asset", id: x.id }); }}><Trash2 size={14} aria-hidden="true" /></button></span></li>))}</ul>)}
          <div className="jcb-form">
            <label>Kind<select value={a.kind} disabled={locked} onChange={e => setA({ ...a, kind: e.target.value as never })}>{KINDS.map(k => <option key={k}>{k}</option>)}</select></label>
            <label>Zone<select value={a.zone} disabled={locked} onChange={e => setA({ ...a, zone: e.target.value as never })}>{ZONES.map(k => <option key={k}>{k}</option>)}</select></label>
            <label>Interface<select value={a.interface} disabled={locked} onChange={e => setA({ ...a, interface: e.target.value as never })}>{IFACES.map(k => <option key={k}>{k}</option>)}</select></label>
          </div>
          <div className="jcb-row-act">
            <button type="button" className="jx-btn jx-btn--primary" disabled={locked} data-testid="button-cmmc-asset-save"
              onClick={async () => { if (await run(a.id ? "Edit asset" : "Add asset", { operation: "asset", ...a })) setA({ kind: a.kind, zone: a.zone, interface: a.interface }); }}>{a.id ? `Save ${short(a.id)}` : "Add asset"}</button>
            {a.id && <button type="button" className="jx-btn" onClick={() => setA({ kind: a.kind, zone: a.zone, interface: a.interface })}>Cancel edit</button>}
          </div>
        </div>
        <div>
          <h3 className="jx-sub">Flows ({ws.flows.length})</h3>
          {ws.flows.length === 0 ? <p className="jx-muted">No flows proposed yet.</p> : (
            <ul className="jcb-rows" role="list">{ws.flows.map(x => (
              <li key={x.id}><span><strong>{name(x.from)}</strong> to <strong>{name(x.to)}</strong><br /><span className="jx-muted">{x.protocol} · {x.purpose} · {x.allowed ? "proposed allow" : "proposed deny"} · enforcement not verified</span></span>
                <span className="jcb-row-act"><button type="button" className="jx-btn jx-btn--ghost" disabled={locked} onClick={() => setF({ id: x.id, from: x.from, to: x.to, protocol: x.protocol, purpose: x.purpose, allowed: x.allowed })}>Edit</button>
                  <button type="button" className="jx-btn jx-btn--ghost" aria-label={`Remove flow ${short(x.id)}`} disabled={locked} onClick={() => { if (window.confirm("Remove this flow proposal?")) run("Remove flow", { operation: "remove-flow", id: x.id }); }}><Trash2 size={14} aria-hidden="true" /></button></span></li>))}</ul>)}
          {ws.assets.length < 2 ? <p className="jx-muted">Add two assets to propose a flow.</p> : (<>
            <div className="jcb-form">
              <label>From<select value={f.from} disabled={locked} onChange={e => setF({ ...f, from: e.target.value })}><option value="">Choose</option>{ws.assets.map(x => <option key={x.id} value={x.id}>{name(x.id)}</option>)}</select></label>
              <label>To<select value={f.to} disabled={locked} onChange={e => setF({ ...f, to: e.target.value })}><option value="">Choose</option>{ws.assets.filter(x => x.id !== f.from).map(x => <option key={x.id} value={x.id}>{name(x.id)}</option>)}</select></label>
              <label>Protocol<select value={f.protocol} disabled={locked} onChange={e => setF({ ...f, protocol: e.target.value as never })}>{PROTOCOLS.map(k => <option key={k}>{k}</option>)}</select></label>
              <label>Purpose<select value={f.purpose} disabled={locked} onChange={e => setF({ ...f, purpose: e.target.value as never })}>{PURPOSES.map(k => <option key={k}>{k}</option>)}</select></label>
            </div>
            <label className="jcb-ack"><input type="checkbox" checked={f.allowed} disabled={locked} onChange={e => setF({ ...f, allowed: e.target.checked })} /> Propose as allowed (not enforced)</label>
            <div className="jcb-row-act">
              <button type="button" className="jx-btn jx-btn--primary" disabled={locked || !f.from || !f.to || f.from === f.to} data-testid="button-cmmc-flow-save"
                onClick={async () => { if (await run(f.id ? "Edit flow" : "Add flow", { operation: "flow", ...f })) setF({ ...f, id: undefined }); }}>{f.id ? `Save ${short(f.id)}` : "Add flow"}</button>
              {f.id && <button type="button" className="jx-btn" onClick={() => setF({ ...f, id: undefined })}>Cancel edit</button>}
            </div>
          </>)}
        </div>
      </div>
    </Step>
  );
}

function CollectStep({ ws, locked, run }: { ws: Workspace; locked: boolean; run: Run }) {
  const approved = ws.configuration?.sources ?? [];
  const [source, setSource] = useState<Source | "">(approved[0] ?? "");
  const [rat, setRat] = useState<Record<string, typeof RATIONALES[number]>>({});
  const [ok, setOk] = useState<Record<string, boolean>>({});
  const [now, setNow] = useState(() => Date.now());
  async function exportRow(c: Collection) {
    const v = await run("Export projection", { operation: "export", id: c.id, approveProjection: true, classification: c.classification }, "approved-download");
    if (!v?.projection) return;
    const url = URL.createObjectURL(new Blob([JSON.stringify(v.projection, null, 2)], { type: "application/json" }));
    const link = document.createElement("a"); link.href = url; link.download = "jacob-non-cui-projection.json"; link.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    setOk(o => ({ ...o, [c.id]: false }));
  }
  return (
    <Step n={3} title="Collect, review, export" hint="Review is your check of source and scope, not independent acceptance.">
      <div className="jcb-form">
        <label>Approved source<select value={source} disabled={locked || approved.length === 0} onChange={e => setSource(e.target.value as Source)} data-testid="select-cmmc-source">
          <option value="">{approved.length ? "Choose" : "Approve a scope first"}</option>{approved.map(s => <option key={s} value={s}>{SOURCE_LABEL[s]}</option>)}</select></label>
        <button type="button" className="jx-btn jx-btn--primary" disabled={locked || !source || !approved.includes(source as Source)} onClick={() => { setNow(Date.now()); run("Collect", { operation: "collect", source }); }} data-testid="button-cmmc-collect">Collect once</button>
      </div>
      {source && UNAVAILABLE[source as Source] && <p className="jcb-notice jcb-notice--warn">{UNAVAILABLE[source as Source]}</p>}
      {ws.collections.length === 0 ? <p className="jx-muted jcb-empty">No collections yet. Each collection is one explicit action.</p> : (
        <ul className="jcb-colls" role="list">{ws.collections.slice(0, 20).map(c => {
          const fresh = now - Date.parse(c.at) <= MAX_AGE;
          const canExport = c.state === "collected" && c.review?.decision === "reviewed" && fresh;
          return (
            <li key={c.id} data-state={c.state} data-testid={`row-collection-${short(c.id)}`}>
              <div className="jcb-coll-head"><strong>{SOURCE_LABEL[c.source]}</strong><span className={`jcb-pill jcb-pill--${c.state}`}>{c.state}</span><span className="jx-muted">{fmt(c.at)} · {c.classification}</span></div>
              <p className="jx-muted">{c.reason.replace(/-/g, " ")}. Mapped controls {c.controls.join(", ")} (mapping, not assessment).</p>
              {c.observation && <dl className="jcb-obs">
                <div><dt>Enclave process</dt><dd>{c.observation.enclaveProcess ? "yes" : "no"}</dd></div>
                <div><dt>Egress guard</dt><dd>{c.observation.egressGuardInstalled ? "installed" : "not installed"}</dd></div>
                <div><dt>FIPS mode</dt><dd>{c.observation.fipsModeActive ? "active" : "inactive"}</dd></div>
                <div><dt>Validated crypto</dt><dd>not established</dd></div>
                <div><dt>Direct mTLS</dt><dd>not verified</dd></div>
                <div><dt>Org approval</dt><dd>not established</dd></div>
              </dl>}
              {c.review ? <p className="jcb-tag">Human review: {c.review.decision} · {c.review.rationale.replace(/-/g, " ")} · {fmt(c.review.at)}</p> : (
                <div className="jcb-form">
                  <label>Rationale<select value={rat[c.id] ?? "checked-source-and-scope"} disabled={locked} onChange={e => setRat({ ...rat, [c.id]: e.target.value as never })}>{RATIONALES.map(r => <option key={r} value={r}>{r.replace(/-/g, " ")}</option>)}</select></label>
                  <button type="button" className="jx-btn" disabled={locked || c.state !== "collected"} onClick={() => run("Mark reviewed", { operation: "review", id: c.id, decision: "reviewed", rationale: rat[c.id] ?? "checked-source-and-scope", classification: c.classification })}>Mark reviewed</button>
                  <button type="button" className="jx-btn" disabled={locked} onClick={() => run("Reject", { operation: "review", id: c.id, decision: "rejected", rationale: rat[c.id] ?? "source-unavailable", classification: c.classification })}>Reject</button>
                </div>)}
              {c.review?.decision === "reviewed" && c.state === "collected" && (
                fresh ? <div className="jcb-export">
                  <label className="jcb-ack"><input type="checkbox" checked={!!ok[c.id]} disabled={locked} onChange={e => setOk({ ...ok, [c.id]: e.target.checked })} /> I approve downloading this projection only. No inventory, identifiers or history.</label>
                  <button type="button" className="jx-btn jx-btn--primary" disabled={locked || !ok[c.id] || !canExport} onClick={() => exportRow(c)} data-testid={`button-export-${short(c.id)}`}><Download size={14} aria-hidden="true" /> Export</button>
                </div> : <p className="jx-muted">Older than 15 minutes. Collect again and review to export.</p>)}
            </li>);
        })}</ul>)}
    </Step>
  );
}

function History({ ws }: { ws: Workspace }) {
  const [limit, setLimit] = useState(30);
  return (
    <details className="jx-card jcb-hist"><summary>Workspace history ({ws.history.length})</summary>
      {ws.history.length === 0 ? <p className="jx-muted">No saved operations yet.</p> :
        <ol className="jx-history">{ws.history.slice(0, limit).map((h, i) => <li key={`${h.at}${i}`}><span className="jx-tag">{h.operation}</span><span className="jx-history__label jcb-mono">{h.recordId ? short(h.recordId) : "scope"}</span><span className="jx-muted">{fmt(h.at)}</span>{h.command && <details><summary>Saved command</summary><pre style={{ whiteSpace: "pre-wrap", overflowWrap: "anywhere" }}>{JSON.stringify(h.command, null, 2)}</pre></details>}</li>)}</ol>}
      {limit < ws.history.length && <button type="button" className="jx-btn" onClick={() => setLimit(n => n + 30)}>Show older operations</button>}
    </details>
  );
}

function Basis({ view }: { view: View }) {
  return (
    <section className="jx-card jcb-basis" aria-labelledby="jcb-basis-h" data-testid="panel-cmmc-basis">
      <h2 id="jcb-basis-h" className="jx-card__title">Shared responsibility</h2>
      <p className="jx-muted">Guardian Posse supports CMMC preparation as an external service provider within your written scope. Assessment and certification remain independent.</p>
      <dl className="jcb-obs">
        <div><dt>You</dt><dd>Propose scope, assets and flows; approve inputs; review.</dd></div>
        <div><dt>Jacob</dt><dd>Records fixed observations and keeps them separate from proposals.</dd></div>
        <div><dt>Assessor</dt><dd>Independent determination. Not made here.</dd></div>
      </dl>
      <p className="jx-muted">Source baseline: <a href={view.sourceBasis.locator} target="_blank" rel="noreferrer">{view.sourceBasis.baseline}</a>. Control mappings are references, not assessment results.</p>
      <p className="jx-muted">CUI transfer: denied ({view.cuiTransfer.reason.replace(/-/g, " ")}).</p>
      <ul className="jcb-missing">{view.missingSources.map(m => <li key={m}>{m}</li>)}</ul>
    </section>
  );
}
