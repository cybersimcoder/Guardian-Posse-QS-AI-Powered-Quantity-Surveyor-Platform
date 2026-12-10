import { useEffect, useState } from "react";
import { useAuth } from "@/lib/authContext";
import { operatorAuthSource } from "@/lib/hub-operator-auth-source";
import { useHubGovernanceTelemetry } from "@/hooks/use-hub-governance-telemetry";
import { summarizeGovernance } from "@/lib/hub-governance-telemetry";

type Q = { isError: boolean; error: unknown; isPending: boolean; isFetching: boolean; fetchStatus?: string; dataUpdatedAt: number; data?: unknown };

function Freshness({ q, label }: { q: Q; label: string }) {
  const when = q.dataUpdatedAt ? new Date(q.dataUpdatedAt).toLocaleTimeString() : "never";
  const age = q.dataUpdatedAt ? Date.now() - q.dataUpdatedAt : Infinity;
  const state = q.isError ? (q.data ? "FAILED - showing retained data, NOT live" : "FAILED")
    : q.fetchStatus === "paused" ? "PAUSED - NOT live"
      : q.isPending ? "loading" : q.isFetching ? "refreshing"
        : age < 0 ? "CLOCK GAP - NOT live" : age > 60000 ? "STALE - NOT live" : "recent read";
  return (
    <p className="text-[11px] font-mono text-slate-400" data-testid={`status-${label}`}>
      {label}: {state} - last success {when}
      {q.isError && <span className="text-rose-400"> - {(q.error as Error)?.message ?? "error"}</span>}
    </p>
  );
}

function Stat({ k, v, id }: { k: string; v: string | number; id: string }) {
  return (
    <div className="rounded-lg border border-slate-700/60 bg-slate-900/50 p-3">
      <div className="text-[10px] uppercase tracking-wide text-slate-400">{k}</div>
      <div className="text-xl font-mono text-slate-100" data-testid={`stat-${id}`}>{v}</div>
    </div>
  );
}

function Inner({ initialProjectId }: { initialProjectId?: number }) {
  const auth = useAuth();
  const [selected, setSelected] = useState<number | undefined>(initialProjectId);
  const [manual, setManual] = useState("");
  const [now, setNow] = useState(Date.now);
  const [newName, setNewName] = useState("");
  const [requestId, setRequestId] = useState("");
  const [saving, setSaving] = useState(false);
  const [creationError, setCreationError] = useState("");
  const [reconnecting, setReconnecting] = useState(false);
  const [reconnectError, setReconnectError] = useState("");
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 5000);
    return () => clearInterval(timer);
  }, []);
  const t = useHubGovernanceTelemetry(selected);
  const { projects, health, governance } = t;
  const summary = governance.data ? summarizeGovernance(governance.data.evidence, now) : null;

  if (t.authState !== "ready") {
    return (
      <section data-testid="state-auth" className="rounded-xl border border-amber-700/50 bg-amber-950/20 p-4 text-sm text-amber-200">
        {t.authState === "loading" ? "Checking session. No telemetry is shown until the session is ready."
          : t.authState === "signed-out" ? "Signed out. Sign in to read Mac Hub governance telemetry. No cached data is displayed."
            : "Session error. Telemetry is hidden until the API session is restored."}
        {t.authState !== "loading" && auth.reconnectApiSession && (
          <button type="button" disabled={reconnecting} data-testid="button-restore-governance-session"
            className="ml-3 rounded border border-amber-400/40 px-3 py-1.5 disabled:opacity-50"
            onClick={async () => {
              setReconnecting(true); setReconnectError("");
              try { await auth.reconnectApiSession?.(); }
              catch { setReconnectError("Session restoration failed. Check the current account and API connection; no telemetry was admitted."); }
              finally { setReconnecting(false); }
            }}>{reconnecting ? "Restoring session…" : "Restore API session"}</button>
        )}
        {reconnectError && <p role="alert" className="mt-2">{reconnectError}</p>}
      </section>
    );
  }

  const list = projects.data ?? [];
  const projectsUnavailable = projects.isError || !projects.data;
  const manualId = Number(manual);
  const manualValid = Number.isSafeInteger(manualId) && manualId > 0;
  const rt = health.data?.runtime;
  const ev = governance.data?.evidence;
  const chain = governance.data?.chain;
  const assurance = governance.data?.assurance;
  const receipts = ev ? [...ev.receipts].slice(-20).reverse() : [];
  const dataStale = governance.isError || governance.fetchStatus === "paused" ||
    !governance.dataUpdatedAt || now < governance.dataUpdatedAt || now - governance.dataUpdatedAt > 60000;

  return (
    <section data-testid="hub-governance-telemetry" className="space-y-5 text-slate-200">
      <div className="rounded-lg border border-slate-700 bg-slate-900/60 p-3 text-xs leading-relaxed text-slate-300">
        Recorded governance and service probes from the configured API host. Installed-Mac acceptance is <strong>not independently verified by this view</strong>.
        Existing v1 Governor adapters have no external host effects. Nothing on this view approves or executes anything.
        {t.local && <p className="mt-2" data-testid="local-project-namespace">
          Local account namespace only. Existing QS/Clerk projects are not imported or joined by email.
          Registering a project records ownership, not agent execution or enforcement.
          This local protocol is registration-only; its counts do not describe existing decision journals or installed app activity.
        </p>}
      </div>

      {t.local && <form className="flex flex-wrap items-end gap-2" data-testid="form-register-local-project"
        onSubmit={async event => {
          event.preventDefault(); if (saving || !newName.trim()) return;
          setSaving(true); setCreationError("");
          try {
            const key = requestId || crypto.randomUUID(); setRequestId(key);
            const created = await t.registerLocalProject(newName.trim(), key);
            setSelected(created.id); setManual(String(created.id)); setNewName(""); setRequestId("");
          } catch (error) { setCreationError(error instanceof Error ? error.message : "Local registration failed"); }
          finally { setSaving(false); }
        }}>
        <label className="text-xs">New local project (operator/admin role required)
          <input aria-label="New local project name" maxLength={160} disabled={saving} value={newName}
            onChange={event => { setNewName(event.target.value); setRequestId(""); }}
            className="mt-1 block rounded border border-slate-600 bg-slate-950 px-2 py-1.5 text-sm" />
        </label>
        <button disabled={saving || !newName.trim()} className="rounded border border-cyan-800 px-3 py-1.5 text-sm disabled:opacity-40">
          {saving ? "Registering…" : "Register local project"}
        </button>
        {creationError && <p role="alert" className="basis-full text-xs text-rose-300">{creationError}</p>}
      </form>}

      <div className="flex flex-wrap items-end gap-3">
        {list.length > 0 && !projects.isError ? (
          <label className="text-xs">Project
            <select data-testid="select-project" value={selected ?? ""} onChange={(e) => setSelected(e.target.value ? Number(e.target.value) : undefined)}
              className="mt-1 block rounded border border-slate-600 bg-slate-950 px-2 py-1.5 text-sm">
              <option value="">Select a project</option>
              {list.map((p) => <option key={p.id} value={p.id}>{p.name} (#{p.id})</option>)}
            </select>
          </label>
        ) : (
          <form className="text-xs" onSubmit={(e) => { e.preventDefault(); if (manualValid) setSelected(manualId); }}>
            <label>Project ID (project list {projects.isPending ? "loading" : "unavailable or empty"})
              <input data-testid="input-project-id" inputMode="numeric" value={manual} onChange={(e) => setManual(e.target.value)}
                className="mt-1 block w-32 rounded border border-slate-600 bg-slate-950 px-2 py-1.5 text-sm font-mono" />
            </label>
            <button type="submit" disabled={!manualValid} data-testid="button-load-project"
              className="mt-1 rounded border border-slate-600 px-2 py-1 disabled:opacity-40">Load</button>
          </form>
        )}
        <button type="button" onClick={t.refresh} data-testid="button-refresh"
          className="rounded border border-slate-600 px-3 py-1.5 text-sm hover:bg-slate-800">Refresh</button>
      </div>

      <div className="space-y-0.5">
        <Freshness q={projects as Q} label="projects" />
        <Freshness q={health as Q} label="probes" />
        {selected !== undefined && <Freshness q={governance as Q} label="governance" />}
      </div>

      <div data-testid="panel-probes" className="rounded-xl border border-slate-700 p-4">
        <h3 className="mb-2 text-sm font-bold uppercase tracking-widest text-slate-300">Service probes (API host)</h3>
        <p className="mb-3 text-xs text-slate-400" data-testid="probe-scope-explanation">
          These are database, Ollama and local-port checks on the configured API host, not a check of
          the published website or your remote Mac. Nucleus daemon ports and a development web-server
          port may be absent on a cloud server even while the website and API are online.
          An in-process codec, a native daemon and a field receipt are separate evidence sources.
        </p>
        {!health.data ? <p className="text-sm text-slate-400">{health.isPending ? "Loading probes" : "No probe data available."}</p> : (
          <div className={health.isError ? "opacity-60" : ""}>
            {health.isError && <p className="mb-2 text-xs text-rose-400">Retained from an earlier read. Not live.</p>}
            <p className="mb-2 text-xs text-cyan-300" data-testid="api-response-status">
              {health.isError || health.fetchStatus === "paused" || now < health.dataUpdatedAt || now - health.dataUpdatedAt > 60000
                ? "An earlier API reply is retained; current API reachability is not confirmed."
                : "API response received with probe results. A probe error does not mean the API is offline."}
              {" "}Database probe: {health.data.services.postgres?.status ?? "not reported"}.
            </p>
            <p className="text-sm" data-testid="text-health-status">Reported status: {health.data.status} - uptime {Math.round(health.data.uptime_s)} s - sampled {health.data.timestamp}</p>
            <ul className="mt-2 grid gap-1 sm:grid-cols-2">
              {Object.entries(health.data.services).map(([name, s]) => (
                <li key={name} className="flex justify-between rounded border border-slate-800 px-2 py-1 text-xs font-mono" data-testid={`probe-${name}`}>
                  <span>{name}</span><span>{s.status} / {s.latency_ms} ms</span>
                </li>
              ))}
            </ul>
            <div className="mt-3 rounded border border-slate-800 p-2 text-xs" data-testid="text-runtime">
              {rt ? <>API host runtime: {rt.platform}/{rt.arch}. This describes the server running the API, not a physically verified Mac.
                Host identity verified: {String(rt.hostIdentityVerified)}. Control effects verified: {String(rt.controlEffectsVerified)}.</>
                : "Runtime scope not reported. No Mac identity is established."}
            </div>
          </div>
        )}
      </div>

      <div data-testid="panel-governance" className="rounded-xl border border-slate-700 p-4">
        <h3 className="mb-2 text-sm font-bold uppercase tracking-widest text-slate-300">Governor receipts</h3>
        {ev && !dataStale && <a className="mb-3 inline-block text-xs text-cyan-300 underline"
          download={`crta-receipt-snapshot-${selected}.json`}
          href={`data:application/json;charset=utf-8,${encodeURIComponent(JSON.stringify({
            schema: "gp.governance.receipt-snapshot.v1",
            exportKind: "evidence-snapshot-not-issued-certificate",
            sourceScope: t.local ? "configured-local-hub-api" : "configured-hosted-api",
            projectId: selected,
            readAt: new Date(governance.dataUpdatedAt).toISOString(),
            evidence: ev, chain, assurance,
          }, null, 2))}`}>
          Download CRTA receipt snapshot (not a signed certificate)
        </a>}
        <div className="mb-4 rounded border border-cyan-900/60 bg-cyan-950/20 p-3 text-xs" data-testid="automatic-assurance">
          <strong>Automatic verification · system changes require human approval</strong>
          <p className="mt-1">While this view is open, the selected project is read and rechecked every 10 seconds.
            Authentication is enforced by the evidence endpoint. No tools are dispatched and no policies are activated.</p>
          {assurance && !dataStale ? <>
            <p className="mt-2">Snapshot check: {assurance.status} · {assurance.receiptsChecked} receipts checked · {assurance.checkedAt}</p>
            <p className="mt-1 break-all font-mono" data-testid="assurance-digest">SHA-256: {assurance.evidenceSha256 ?? "unavailable"}</p>
            <p className="mt-1">{assurance.coverage}. Unkeyed consistency is not a signature or enforcement evidence.</p>
            <a className="mt-2 inline-block underline" download={`governance-check-${selected}.json`}
              href={`data:application/json;charset=utf-8,${encodeURIComponent(JSON.stringify(assurance, null, 2))}`}>
              Download hash-only verification report
            </a>
          </> : <p className="mt-2 text-amber-200">
            {dataStale ? "Current verification unavailable; an earlier result is not live." :
              "Select an owned project and obtain a fresh authenticated evidence read to verify it."}
          </p>}
          <p className="mt-2 text-slate-400">This browser view is not an always-on Mac service. Local registration and cloud Governor evidence
            remain separate; other applications are not automatically covered.</p>
        </div>
        {selected === undefined ? <p className="text-sm text-slate-400" data-testid="state-no-project">Select or enter a project to read its governance evidence.</p>
          : !ev ? <p className="text-sm text-slate-400" data-testid="state-governance-empty">{governance.isPending ? "Loading evidence" : "Evidence could not be read for this project."}</p>
            : (
              <div className={dataStale ? "opacity-60" : ""}>
                {dataStale && <p className="mb-2 text-xs text-rose-400" data-testid="text-stale">Latest read failed, paused or aged out. Values below are retained and not live.</p>}
                {chain?.status !== "consistent" && chain?.status !== "empty" &&
                  <p className="mb-2 text-xs text-amber-300">UNVERIFIED snapshot. Counts are recorded claims, not verified execution.</p>}
                {summary && <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
                  {t.local && <Stat id="registrations" k="Ownership receipts" v={ev.receipts.filter(r => r.eventType === "local.project.create").length} />}
                  <Stat id="proposals" k="Proposals" v={summary.proposals} />
                  <Stat id="approvals" k="Recorded approvals" v={summary.recordedApprovals} />
                  <Stat id="awaiting" k="Awaiting approval" v={summary.awaitingApproval} />
                  <Stat id="executed" k="Executed receipts" v={summary.executed} />
                  <Stat id="denied" k="Denied" v={summary.denied} />
                  <Stat id="failed" k="Failed" v={summary.failed} />
                  <Stat id="expired" k="Expired" v={summary.expired} />
                  <Stat id="missing" k="Missing terminal" v={summary.missingTerminal} />
                </div>}
                <p className="mt-3 text-xs font-mono" data-testid="text-chain">
                  Chain: {chain?.status ?? "unknown"} ({chain?.checked ?? 0} checked). {chain?.status === "consistent"
                    ? "Unkeyed self-consistency only; not a signature, not native protection." : chain?.reason}
                </p>
                <p className="break-all text-[11px] font-mono text-slate-400" data-testid="text-chain-head">Head {ev.chainHead}</p>
                <p className="mt-1 text-[11px] text-slate-400">Evidence freshness: {summary?.evidenceFreshness}. {ev.disclaimer}</p>
                {receipts.length === 0 ? <p className="mt-3 text-sm text-slate-300" data-testid="state-no-receipts">Authenticated read succeeded. No governance receipts are recorded for this project.</p> : (
                  <div className="mt-3 overflow-x-auto">
                    <table className="w-full text-left text-xs font-mono" data-testid="table-receipts">
                      <thead><tr className="text-slate-400"><th>Seq</th><th>Event</th><th>Outcome</th><th>Time</th><th>Hash</th></tr></thead>
                      <tbody>{receipts.map((r) => (
                        <tr key={r.id} className="border-t border-slate-800" data-testid={`row-receipt-${r.sequence}`}>
                          <td>{r.sequence}</td><td>{r.eventType}</td><td>{r.outcome}</td><td>{r.createdAt}</td>
                          <td title={r.receiptHash}>{r.receiptHash.slice(0, 12)}</td>
                        </tr>))}</tbody>
                    </table>
                  </div>)}
              </div>)}
      </div>
      {projectsUnavailable && !projects.isPending && <span className="hidden" data-testid="flag-projects-unavailable" />}
    </section>
  );
}

export function HubGovernanceTelemetry({ initialProjectId }: { initialProjectId?: number }) {
  const auth = useAuth();
  const key = `${operatorAuthSource(auth)}:${auth.userId ?? ""}:${auth.isSignedIn}`;
  return <Inner key={key} initialProjectId={initialProjectId} />;
}
export default HubGovernanceTelemetry;
