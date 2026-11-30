import { useLayoutEffect, useMemo, useRef, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Link, useLocation, useSearch } from "wouter";
import {
  ArrowRight, ArrowUpRight, CircleAlert, FolderOpen, Lock, MessageSquareText, Network,
  Plus, RefreshCw, Ruler, FileText, History, Gauge, MonitorCog, Settings2,
} from "lucide-react";
import { useGetJacobRelease, getGetJacobReleaseQueryKey, type GetJacobRelease200 } from "@workspace/api-client-react";
import { NewProjectModal } from "@/components/NewProjectModal";
import SiteMeta from "@/components/SiteMeta";
import { useAuth } from "@/lib/authContext";
import { getApiBase, apiHeaders } from "@/lib/api";
import { resolveHubUrl } from "@/lib/hubUrl";
import jacobArtwork from "@/assets/jacob-nuclear-landing.png";
import "./JacobEntry.css";

class HttpError extends Error {
  constructor(public status: number, message: string) { super(message); }
}

async function getJson<T>(path: string): Promise<T> {
  const res = await fetch(`${getApiBase()}${path}`, { headers: apiHeaders(), credentials: "include" });
  if (!res.ok) throw new HttpError(res.status, res.status === 401 ? "Your session is no longer authorized." : `Request failed (${res.status}).`);
  return res.json() as Promise<T>;
}

type ProjectRow = { id: number; name?: string; status?: string; address?: string; overallCompletion?: number | string | null };
type Stats = {
  totalPhotos: number; analyzedPhotos: number; totalMeasurements: number; pendingQuestions: number;
  answeredQuestions: number; boqItems: number; avgConsensusConfidence: number | null; flaggedMeasurements: number;
};
type Timeline = {
  claims?: { id: number; claimNumber?: number | string; periodEnd?: string; status?: string }[];
  ncr?: { id: number; unitName?: string; breachType?: string; status?: string; createdAt?: string }[];
  surveys?: { id: number; surveyName?: string; status?: string; updatedAt?: string; createdAt?: string }[];
};
type HistoryEvent = { key: string; at: string | null; kind: string; label: string; status?: string };

function errorText(err: unknown) {
  if (err instanceof HttpError && err.status === 401) return "Your session is not authorized for this request. Sign in again to continue.";
  return err instanceof Error ? err.message : "Request failed.";
}
const isUnauthorized = (err: unknown) => err instanceof HttpError && err.status === 401;

function toHistory(t: Timeline | undefined): HistoryEvent[] {
  if (!t) return [];
  const rows: HistoryEvent[] = [
    ...(t.claims ?? []).map((c) => ({ key: `c${c.id}`, at: c.periodEnd ?? null, kind: "Claim", label: `Progress claim ${c.claimNumber ?? c.id}`, status: c.status })),
    ...(t.ncr ?? []).map((n) => ({ key: `n${n.id}`, at: n.createdAt ?? null, kind: "NCR", label: `${n.unitName ?? "Unit"} · ${n.breachType ?? "nonconformance"}`, status: n.status })),
    ...(t.surveys ?? []).map((s) => ({ key: `s${s.id}`, at: s.updatedAt ?? s.createdAt ?? null, kind: "Survey", label: s.surveyName ?? `Survey ${s.id}`, status: s.status })),
  ];
  return rows.sort((a, b) => (b.at ?? "").localeCompare(a.at ?? "")).slice(0, 8);
}

const STEPS = ["Sign in", "Connections", "Project", "Actions", "Results"];

export default function JacobEntry() {
  const auth = useAuth();
  const queryClient = useQueryClient();
  const [, navigate] = useLocation();
  const search = useSearch();
  const [newProjectScope, setNewProjectScope] = useState<string | null>(null);
  const requested = new URLSearchParams(search).get("project");

  const ready = auth.isSignedIn && auth.apiSessionStatus === "ready" && !!auth.userId;
  const identity = [auth.userId ?? null, auth.authSource ?? null, auth.apiSessionEpoch ?? null] as const;
  const identityKey = JSON.stringify(identity);
  const currentIdentity = useRef<string | null>(identityKey);
  useLayoutEffect(() => {
    currentIdentity.current = identityKey;
    return () => { currentIdentity.current = null; };
  }, [identityKey]);
  const showNew = ready && newProjectScope === identityKey;
  const projectsKey = ["jacob", "projects", ...identity];

  const projectsQ = useQuery<ProjectRow[]>({
    queryKey: projectsKey,
    queryFn: async () => {
      const rows = await getJson<unknown>("/api/projects");
      if (!Array.isArray(rows) || rows.some(p => !p || !Number.isSafeInteger(p.id) || p.id <= 0)) {
        throw new Error("Project list unavailable: unexpected server response.");
      }
      return rows as ProjectRow[];
    },
    enabled: ready,
    retry: false,
    staleTime: 0,
    refetchInterval: 30_000,
  });
  // React Query retains data after a failed refetch. Retained data must not be
  // treated as current project admission after a denial or unavailable lookup.
  const projects = useMemo(() => ready && projectsQ.isSuccess ? projectsQ.data : [],
    [ready, projectsQ.isSuccess, projectsQ.data]);
  const selected = requested ? projects.find((p) => String(p.id) === requested) ?? null : null;
  const selectedId = selected?.id ?? null;
  const rejected = !!requested && projectsQ.isSuccess && !selected;

  const statsQ = useQuery<Stats>({
    queryKey: ["jacob", "stats", ...identity, selectedId],
    queryFn: () => getJson<Stats>(`/api/projects/${selectedId}/stats`),
    enabled: ready && selectedId !== null, retry: false,
    refetchInterval: 30_000,
  });
  const timelineQ = useQuery<Timeline>({
    queryKey: ["jacob", "timeline", ...identity, selectedId],
    queryFn: () => getJson<Timeline>(`/api/projects/${selectedId}/timeline`),
    enabled: ready && selectedId !== null, retry: false,
    refetchInterval: 30_000,
  });
  const fabricQ = useQuery<{ status?: unknown[] }>({
    queryKey: ["jacob", "fabric-status", ...identity, selectedId],
    queryFn: () => getJson(`/api/guardian-fabric/v1/projects/${selectedId}/status`),
    enabled: ready && selectedId !== null, retry: false,
    refetchInterval: 30_000,
  });
  const releaseQ = useGetJacobRelease(undefined, { query: { queryKey: getGetJacobReleaseQueryKey(), retry: false } });

  const select = (id: number | null) => navigate(id === null ? "/jacob" : `/jacob?project=${id}`, { replace: true });
  const history = toHistory(timelineQ.data);
  const step = !ready ? 0 : selected ? 3 : 2;

  return (
    <div className="jx" data-testid="page-jacob">
      <SiteMeta title="Jacob | Guardian Posse QS" description="Operator-owned engineering companion entry." path="/jacob" />
      <header className="jx-hero">
        <img className="jx-hero__art" src={jacobArtwork} alt="Jacob, the Guardian Posse workstation companion, in yellow-and-navy workwear" width={478} height={845} draggable={false} />
        <div className="jx-hero__body">
          <p className="jx-eyebrow">Jacob · operator-owned engineering companion</p>
          <h1 className="jx-title">One entry. Separate authorities.</h1>
          <p className="jx-lede">Pick a project you are authorized for, open the existing Guardian QS actions for it, and read its recorded stats and history. Each other product keeps its own project and session.</p>
          <ol className="jx-steps" aria-label="Jacob workflow">
            {STEPS.map((s, i) => (
              <li key={s} data-state={(i === 0 && ready) || (i === 2 && selected) ? "done" : i === step ? "current" : "todo"} aria-current={i === step ? "step" : undefined}>
                <span>{String(i + 1).padStart(2, "0")}</span>{s}
              </li>
            ))}
          </ol>
        </div>
        <ReleasePanel q={releaseQ} />
      </header>

      {!auth.isLoaded || (auth.isSignedIn && auth.apiSessionStatus === "loading") ? (
        <section className="jx-card" aria-busy="true" data-testid="status-session-loading"><div className="jx-skel w60" /><div className="jx-skel w40" /></section>
      ) : !auth.isSignedIn ? (
        <section className="jx-card jx-onboard" data-testid="panel-onboarding">
          <Lock className="jx-ico" aria-hidden="true" />
          <div>
            <h2>Sign in to see your projects</h2>
            <p>Jacob only lists projects the server confirms for your account. Nothing is shown or remembered before that.</p>
            <button type="button" className="jx-btn jx-btn--primary" onClick={() => auth.requestSignIn?.()} disabled={!auth.requestSignIn} data-testid="button-jacob-signin">Sign in <ArrowRight size={15} aria-hidden="true" /></button>
          </div>
        </section>
      ) : auth.apiSessionStatus === "error" ? (
        <section className="jx-card jx-alert" role="alert" data-testid="status-session-error">
          <CircleAlert className="jx-ico" aria-hidden="true" />
          <div><h2>API session unavailable</h2><p>The verified session could not be exchanged. No project data is loaded.</p>
            {auth.reconnectApiSession && <button type="button" className="jx-btn" onClick={() => auth.reconnectApiSession?.()} data-testid="button-jacob-reconnect"><RefreshCw size={14} aria-hidden="true" /> Reconnect</button>}
          </div>
        </section>
      ) : (
        <div className="jx-grid">
          <section className="jx-card jx-projects" aria-labelledby="jx-projects-h">
            <div className="jx-card__head">
              <h2 id="jx-projects-h"><FolderOpen size={16} aria-hidden="true" /> Authorized projects</h2>
              <button type="button" className="jx-btn jx-btn--ghost" disabled={!ready} onClick={() => setNewProjectScope(identityKey)} data-testid="button-jacob-new-project"><Plus size={14} aria-hidden="true" /> New</button>
            </div>
            {projectsQ.isLoading ? (
              <div aria-busy="true" data-testid="status-projects-loading">{[0, 1, 2].map((i) => <div key={i} className="jx-skel row" />)}</div>
            ) : projectsQ.isError ? (
              <div role="alert" className="jx-inline-error" data-testid="status-projects-error">
                <p>{errorText(projectsQ.error)}</p>
                {isUnauthorized(projectsQ.error)
                  ? <button type="button" className="jx-btn" onClick={() => auth.requestSignIn?.()} data-testid="button-projects-signin">Sign in again</button>
                  : <button type="button" className="jx-btn" onClick={() => projectsQ.refetch()} data-testid="button-projects-retry"><RefreshCw size={14} aria-hidden="true" /> Retry</button>}
              </div>
            ) : projects.length === 0 ? (
              <div className="jx-empty" data-testid="status-projects-empty">
                <p>No projects are assigned to this account yet.</p>
                <button type="button" className="jx-btn jx-btn--primary" disabled={!ready} onClick={() => setNewProjectScope(identityKey)}>Create first project</button>
              </div>
            ) : (
              <ul className="jx-plist" role="list">
                {projects.map((p) => (
                  <li key={p.id}>
                    <button type="button" className="jx-prow" aria-pressed={p.id === selectedId} onClick={() => select(p.id)} data-testid={`button-select-project-${p.id}`}>
                      <span className="jx-prow__name">{p.name || `Project ${p.id}`}</span>
                      <span className="jx-prow__meta">#{p.id}{p.status ? ` · ${p.status}` : ""}</span>
                    </button>
                  </li>
                ))}
              </ul>
            )}
            {rejected && (
              <p className="jx-inline-error" role="status" data-testid="status-project-rejected">
                Project {requested} is not in your authorized list.{" "}
                <button type="button" className="jx-linkbtn" onClick={() => select(null)}>Clear selection</button>
              </p>
            )}
          </section>

          <section className="jx-card jx-work" aria-labelledby="jx-work-h">
            {!selected ? (
              <div className="jx-empty jx-empty--tall" data-testid="status-no-project">
                <h2 id="jx-work-h">Choose a project</h2>
                <p>Project actions, stats and history appear here once you select a project from the server-confirmed list.</p>
              </div>
            ) : (
              <>
                <div className="jx-card__head">
                  <div>
                    <p className="jx-eyebrow">Project #{selected.id}</p>
                    <h2 id="jx-work-h" data-testid="text-selected-project">{selected.name || `Project ${selected.id}`}</h2>
                  </div>
                  <Link href={`/projects/${selected.id}`} className="jx-btn" data-testid="link-project-overview">Open project <ArrowRight size={14} aria-hidden="true" /></Link>
                </div>
                <nav aria-label="Project actions" className="jx-actions">
                  {[
                    { href: `/projects/${selected.id}/ask`, label: "Questions", icon: MessageSquareText, id: "ask" },
                    { href: `/projects/${selected.id}/measurements`, label: "Calculations", icon: Ruler, id: "measurements" },
                    { href: `/projects/${selected.id}/controls`, label: "Controls", icon: Gauge, id: "controls" },
                    { href: `/projects/${selected.id}/report`, label: "Documents and reports", icon: FileText, id: "report" },
                    { href: `/projects/${selected.id}/timeline`, label: "History", icon: History, id: "timeline" },
                  ].map(({ href, label, icon: Icon, id }) => (
                    <Link key={id} href={href} className="jx-action" data-testid={`link-action-${id}`}>
                      <Icon size={16} aria-hidden="true" /><span>{label}</span><ArrowRight size={13} aria-hidden="true" className="jx-action__go" />
                    </Link>
                  ))}
                </nav>

                <h3 className="jx-sub">Recorded stats</h3>
                {statsQ.isLoading ? <div className="jx-stats" aria-busy="true">{[0, 1, 2, 3].map((i) => <div key={i} className="jx-skel stat" />)}</div>
                  : statsQ.isError ? <p className="jx-inline-error" role="alert" data-testid="status-stats-error">{errorText(statsQ.error)}</p>
                  : statsQ.data && (
                    <dl className="jx-stats" data-testid="panel-stats">
                      <div><dt>Measurements</dt><dd>{statsQ.data.totalMeasurements}</dd></div>
                      <div><dt>Flagged</dt><dd>{statsQ.data.flaggedMeasurements}</dd></div>
                      <div><dt>Questions open</dt><dd>{statsQ.data.pendingQuestions}</dd></div>
                      <div><dt>Answered</dt><dd>{statsQ.data.answeredQuestions}</dd></div>
                      <div><dt>Photos analysed</dt><dd>{statsQ.data.analyzedPhotos}/{statsQ.data.totalPhotos}</dd></div>
                      <div><dt>BoQ items</dt><dd>{statsQ.data.boqItems}</dd></div>
                      <div><dt>Consensus</dt><dd>{statsQ.data.avgConsensusConfidence == null ? "None" : `${(statsQ.data.avgConsensusConfidence * (statsQ.data.avgConsensusConfidence <= 1 ? 100 : 1)).toFixed(1)}%`}</dd></div>
                    </dl>
                  )}

                <h3 className="jx-sub">Recent history</h3>
                {timelineQ.isLoading ? <div aria-busy="true">{[0, 1].map((i) => <div key={i} className="jx-skel row" />)}</div>
                  : timelineQ.isError ? <p className="jx-inline-error" role="alert" data-testid="status-timeline-error">{errorText(timelineQ.error)}</p>
                  : history.length === 0 ? <p className="jx-muted" data-testid="status-history-empty">No claims, NCRs or surveys recorded for this project yet.</p>
                  : (
                    <ol className="jx-history" data-testid="list-history">
                      {history.map((e) => (
                        <li key={e.key}><span className="jx-tag">{e.kind}</span><span className="jx-history__label">{e.label}</span>
                          <span className="jx-muted">{e.status ?? ""}{e.at ? ` · ${e.at.slice(0, 10)}` : ""}</span></li>
                      ))}
                    </ol>
                  )}
              </>
            )}
          </section>

          <aside className="jx-side">
            <section className="jx-card" aria-labelledby="jx-conn-h">
              <h2 id="jx-conn-h" className="jx-card__title"><Network size={16} aria-hidden="true" /> Connections</h2>
              <p className="jx-muted">These links open configuration views. They do not prove a connection exists, enroll a device or send anything.</p>
              {selected && (
                <div className="jx-fabric" data-testid="panel-fabric-status">
                  {fabricQ.isLoading ? <div className="jx-skel w60" />
                    : fabricQ.isError ? <p className="jx-inline-error" role="alert" data-testid="status-fabric-error">Fabric status could not be read: {errorText(fabricQ.error)}</p>
                    : <p data-testid="text-fabric-count"><strong>{fabricQ.data?.status?.length ?? 0}</strong> Fabric connection{(fabricQ.data?.status?.length ?? 0) === 1 ? "" : "s"} reported for this project</p>}
                </div>
              )}
              <ul className="jx-links" role="list">
                <li><Link href={selected ? `/connection-fabric?project=${selected.id}` : "/connection-fabric"} data-testid="link-connection-fabric"><Network size={14} aria-hidden="true" /> Connection Fabric</Link></li>
                <li><Link href="/lsoa-dashboard" data-testid="link-lsoa-dashboard"><MonitorCog size={14} aria-hidden="true" /> Desktop Agent Monitor</Link></li>
                <li><Link href="/admin" data-testid="link-admin"><Settings2 size={14} aria-hidden="true" /> Administration</Link></li>
              </ul>
            </section>
            <section className="jx-card" aria-labelledby="jx-other-h">
              <h2 id="jx-other-h" className="jx-card__title">Other product tools</h2>
              <p className="jx-muted">Separate products with their own project and session. The selection above is not carried over.</p>
              <ul className="jx-links" role="list">
                <li><Link href="/kojie" data-testid="link-kojie-hub">Kojie Hub (all tools)</Link></li>
                <li><a href={resolveHubUrl("/kojie-tools/")} data-testid="link-sibling-kojie-tools">Kojie AI tools <ArrowUpRight size={12} aria-hidden="true" /></a></li>
                <li><a href={resolveHubUrl("/forward-plan-engine/")} data-testid="link-sibling-fpe">Forward Plan Engine <ArrowUpRight size={12} aria-hidden="true" /></a></li>
                <li><a href={resolveHubUrl("/guardian-crm/")} data-testid="link-sibling-crm">Guardian Posse CRM <ArrowUpRight size={12} aria-hidden="true" /></a></li>
                <li><a href={resolveHubUrl("/verified-legal-ai/")} data-testid="link-sibling-legal">Verified Legal AI <ArrowUpRight size={12} aria-hidden="true" /></a></li>
                <li><a href={resolveHubUrl("/ai-governance-evidence/")} data-testid="link-sibling-evidence">AI Governance Evidence <ArrowUpRight size={12} aria-hidden="true" /></a></li>
                <li><a href={resolveHubUrl("/guardianposse-grid/")} data-testid="link-sibling-grid">Guardian Posse Grid <ArrowUpRight size={12} aria-hidden="true" /></a></li>
                <li><a href={resolveHubUrl("/talent-scout/")} data-testid="link-sibling-scout">Kojie Talent Scout <ArrowUpRight size={12} aria-hidden="true" /></a></li>
                <li><a href={resolveHubUrl("/sovereign-wl-composer/")} data-testid="link-sibling-whitelabel">Governance WhiteLabel <ArrowUpRight size={12} aria-hidden="true" /></a></li>
                <li><a href={resolveHubUrl("/lsoa-desktop-agent/")} data-testid="link-sibling-desktop">Desktop Agent product page <ArrowUpRight size={12} aria-hidden="true" /></a></li>
                <li className="jx-muted">AutoSpec is profile-dependent; use its commissioned Hub installation. A catalogue entry does not establish local availability.</li>
              </ul>
            </section>
          </aside>
        </div>
      )}

      <NewProjectModal
        key={identityKey}
        open={showNew}
        navigateOnCreated={false}
        loadLegacyKnowledgeBank={false}
        onClose={() => { if (currentIdentity.current === identityKey) setNewProjectScope(null); }}
        onCreated={(p) => {
          // A request from a former account or unmounted page may finish late.
          if (currentIdentity.current !== identityKey) return;
          setNewProjectScope(null);
          queryClient.invalidateQueries({ queryKey: projectsKey });
          select(p.id);
        }}
      />
    </div>
  );
}

function ReleasePanel({ q }: { q: { data?: GetJacobRelease200; isLoading: boolean; isError: boolean } }) {
  const r = q.data;
  const label = !r ? "" : r.compatibilityStatus === "qualified" ? "Qualified" : r.compatibilityStatus === "candidate" ? "Candidate, not qualified" : r.compatibilityStatus === "incompatible" ? "Incompatible" : "Unknown";
  return (
    <aside className="jx-release" aria-label="Jacob release metadata" data-testid="panel-jacob-release">
      <p className="jx-eyebrow">Release</p>
      {q.isLoading ? <><div className="jx-skel w60" /><div className="jx-skel w40" /></>
        : q.isError || !r ? <p className="jx-inline-error" role="alert" data-testid="status-release-error">Release metadata unavailable.</p>
        : (
          <>
            <p className="jx-release__id" data-testid="text-release-id">{r.releaseId}</p>
            <dl>
              <div><dt>Qualification</dt><dd data-testid="text-release-qualification">{r.qualification === "candidate" ? "Candidate, not qualified" : r.qualification}</dd></div>
              <div><dt>Compatibility</dt><dd data-state={r.compatibilityStatus} data-testid="text-release-compat">{label}</dd></div>
              <div><dt>Protocol</dt><dd>v{r.protocolVersion}</dd></div>
              <div><dt>Desktop</dt><dd data-testid="text-desktop-observation">Unknown, no authenticated observation</dd></div>
            </dl>
            {r.components.length > 0 && (
              <ul className="jx-components">
                {r.components.map((c) => <li key={c.id}><span>{c.id}</span><span className="jx-muted">{c.kind} · {c.signing} · {c.delivery}</span></li>)}
              </ul>
            )}
          </>
        )}
    </aside>
  );
}
