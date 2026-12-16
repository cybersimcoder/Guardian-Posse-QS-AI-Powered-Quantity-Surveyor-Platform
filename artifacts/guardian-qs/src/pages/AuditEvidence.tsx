import { useEffect, useRef, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Archive, AlertTriangle, CheckCircle2, Database, Download, ExternalLink, FileSearch, HardDrive, Package, RefreshCw, ShieldQuestion, XCircle } from "lucide-react";
import { useAuth } from "@/lib/authContext";
import { saveBlob } from "@/lib/air-project-api";
import {
  AUDIT_ARCHIVE_CAP, auditKeys, createAuditArchive, getAuditOverview, listAuditArchives, readVerifiedArchive, verifyAuditArchive,
  type AuditEvidenceArchive, type AuditEvidenceVerification,
} from "@/lib/audit-evidence-api";
import { ActivityLog } from "@/components/audit-evidence/ActivityLog";
import { ReceiptLog } from "@/components/audit-evidence/ReceiptLog";
import { OwnedChains } from "@/components/audit-evidence/OwnedChains";
import { ClockEvidence } from "@/components/audit-evidence/ClockEvidence";
import { RadiologicalDemo } from "@/components/audit-evidence/RadiologicalDemo";
import { NativeHubLogs } from "@/components/audit-evidence/NativeHubLogs";
import { EvidenceIntakeActions } from "@workspace/jacob-shell";

const STORAGE_LABEL: Record<string, string> = { "hub-local": "Native Hub disk", "hosted-private": "Hosted private App Storage" };
const STATUS_STYLE: Record<string, string> = {
  available: "border-emerald-500/50 text-emerald-300",
  unavailable: "border-red-500/60 text-red-300",
  "not-collected": "border-[#F2A900]/60 text-[#F2A900]",
};

const LOCATIONS = [
  ["Audit rows", "PostgreSQL table qs_audit_logs"],
  ["API operation logs", "Collected response-completion events in qs_audit_logs; route/status/latency/request ID, no request bodies"],
  ["AUR receipts", "PostgreSQL table audit_trail_receipts"],
  ["Radiological demo runs", "PostgreSQL table gp_radiological_evidence_runs; synthetic inputs, calculated outputs and linked step references"],
  ["Canonical evidence snapshots", "PostgreSQL table gp_evidence_package_snapshots"],
  ["Native operational logs", "Approved fixed Hub sources in GP_LOG_DIR; redacted batches and coverage in gp_native_log_batches / gp_native_log_collections"],
  ["Air monitoring originals", "Separate private air archive (original XLSX bytes stay there)"],
] as const;

export function useAuditIdentity() {
  const { userId, userEmail, authSource, apiSessionEpoch, apiSessionStatus } = useAuth();
  const identity = `${userId || "anonymous"}:${userEmail?.trim().toLowerCase() || "no-email"}:${authSource ?? "unknown"}:${apiSessionEpoch ?? 0}:${apiSessionStatus}`;
  const qc = useQueryClient();
  const last = useRef(identity);
  useEffect(() => {
    if (last.current !== identity) {
      // Clear only the departed session; cancelling the whole audit prefix
      // also cancels the new session's just-mounted reads.
      const previous = ["audit-evidence", last.current];
      last.current = identity;
      void qc.cancelQueries({ queryKey: previous });
      qc.removeQueries({ queryKey: previous });
    }
  }, [identity, qc]);
  return identity;
}

type SaveState = { kind: "idle" } | { kind: "saving" } | { kind: "saved"; rec: AuditEvidenceArchive } | { kind: "unconfirmed"; text: string };

const btn = "inline-flex items-center gap-1.5 rounded border border-[#1f4a6a] bg-[#0b2236] px-2.5 py-1.5 text-xs text-slate-200 hover:border-[#22D3EE] disabled:opacity-40";
const panel = "min-w-0 rounded-lg border border-[#16324a] bg-[#071827]/80 p-4";

export default function AuditEvidence() {
  const auth = useAuth();
  const identity = useAuditIdentity();
  if (!auth.isLoaded || (auth.isSignedIn && auth.apiSessionStatus === "loading")) {
    return <section role="status" data-testid="status-audit-session-loading">Preparing your verified API session…</section>;
  }
  if (!auth.isSignedIn || auth.apiSessionStatus !== "ready" || !auth.userId) {
    return <section role="alert" data-testid="status-audit-session-unavailable">
      Audit evidence is hidden until your verified API session is ready.
      {auth.isSignedIn && auth.reconnectApiSession && <button className={btn} onClick={() => void auth.reconnectApiSession?.()}>Reconnect session</button>}
    </section>;
  }
  return <AuditEvidenceReady key={identity} identity={identity} />;
}

function AuditEvidenceReady({ identity }: { identity: string }) {
  const qc = useQueryClient();
  const scope = useRef(0);
  const [save, setSave] = useState<SaveState>({ kind: "idle" });
  const [confirming, setConfirming] = useState(false);
  const [working, setWorking] = useState<string | null>(null);
  const [rowError, setRowError] = useState<{ id: string; text: string } | null>(null);
  const [verified, setVerified] = useState<Record<string, AuditEvidenceVerification>>({});

  useEffect(() => { scope.current++; setSave({ kind: "idle" }); setConfirming(false); setWorking(null); setRowError(null); setVerified({}); }, [identity]);
  useEffect(() => () => { scope.current++; }, []);

  const overview = useQuery({ queryKey: auditKeys.overview(identity), queryFn: ({ signal }) => getAuditOverview(signal), refetchOnMount: "always", staleTime: 30_000 });
  const list = useQuery({ queryKey: auditKeys.archives(identity), queryFn: ({ signal }) => listAuditArchives(signal), refetchOnMount: "always", staleTime: 30_000, refetchInterval: 60_000 });

  const create = async () => {
    if (archiveStorageUnavailable) return;
    const mine = ++scope.current;
    setConfirming(false); setSave({ kind: "saving" });
    try {
      const rec = await createAuditArchive();
      if (mine === scope.current) setSave({ kind: "saved", rec });
    } catch (e) {
      if (mine === scope.current) setSave({ kind: "unconfirmed", text: e instanceof Error ? e.message : "Request failed." });
    } finally {
      void qc.invalidateQueries({ queryKey: auditKeys.overview(identity) });
      void qc.invalidateQueries({ queryKey: auditKeys.archives(identity) });
    }
  };

  const run = async <T,>(rec: AuditEvidenceArchive, kind: string, fetcher: () => Promise<T>, use: (v: T) => void) => {
    const mine = ++scope.current;
    setWorking(`${rec.id}:${kind}`); setRowError(null);
    try { const v = await fetcher(); if (mine === scope.current) use(v); }
    catch (e) { if (mine === scope.current) setRowError({ id: rec.id, text: e instanceof Error ? e.message : "Request failed." }); }
    finally { if (mine === scope.current) setWorking(null); }
  };

  const o = overview.data;
  const archiveStorageUnavailable = !overview.isSuccess || o?.sources.some(s => s.id === "archive-storage" && s.status !== "available");
  const gaps = o?.sources.filter(s => s.status !== "available") ?? [];
  const archives = list.data?.archives ?? [];

  return (
    <div className="mx-auto max-w-6xl space-y-5 text-slate-200" data-testid="page-audit-evidence">
      <header className="flex flex-wrap items-end justify-between gap-3 border-b border-[#16324a] pb-4">
        <div>
          <p className="font-mono text-[10px] uppercase tracking-[0.2em] text-[#22D3EE]">Guardian Posse · custody</p>
          <h1 className="mt-1 font-display text-3xl font-bold text-foreground">Audit &amp; Evidence</h1>
          <p className="mt-1 max-w-3xl text-sm text-slate-400">Where your audit records and receipts live, and exact retained snapshot files of them. Scope is your verified account only: not all tenants, and not a local-to-cloud sync.</p>
        </div>
        <a href="/ai-governance-evidence/packages" className={btn} data-testid="link-evidence-packages"><Package className="h-3.5 w-3.5" /> Canonical Evidence Packages <ExternalLink className="h-3 w-3" /></a>
      </header>
      <EvidenceIntakeActions />

      <RadiologicalDemo key={`rad-${identity}`} identity={identity} />
      <NativeHubLogs key={`native-${identity}`} identity={identity} />

      <section className={panel} data-testid="panel-locations">
        <h2 className="flex items-center gap-2 text-sm font-semibold uppercase tracking-wider text-slate-300"><Database className="h-4 w-4 text-[#22D3EE]" /> Where records reside</h2>
        <dl className="mt-3 grid gap-x-6 gap-y-2 sm:grid-cols-[220px_1fr]">
          {LOCATIONS.map(([k, v]) => <div key={k} className="contents"><dt className="text-xs text-slate-400">{k}</dt><dd className="break-all font-mono text-xs text-slate-200">{v}</dd></div>)}
        </dl>
      </section>

      <section className={panel} data-testid="panel-sources">
        <div className="flex flex-wrap items-start justify-between gap-2">
          <h2 className="flex items-center gap-2 text-sm font-semibold uppercase tracking-wider text-slate-300"><FileSearch className="h-4 w-4 text-[#22D3EE]" /> Current source adapters</h2>
          <button className={btn} onClick={() => void overview.refetch()} disabled={overview.isFetching} data-testid="button-overview-refresh"><RefreshCw className={`h-3.5 w-3.5 ${overview.isFetching ? "animate-spin" : ""}`} /> Reload</button>
        </div>
        {overview.isLoading && <div className="mt-3 space-y-2" data-testid="status-overview-loading">{[0, 1, 2, 3].map(i => <div key={i} className="h-9 animate-pulse rounded bg-[#0b2236]" />)}</div>}
        {overview.isError && (
          <div role="alert" className="mt-3 flex flex-wrap items-center gap-3 rounded border border-red-500/60 bg-red-500/10 p-2 text-sm text-red-300" data-testid="text-overview-error">
            {overview.error instanceof Error ? overview.error.message : "Could not load audit sources."}
            <button className={btn} onClick={() => void overview.refetch()} data-testid="button-overview-retry">Retry</button>
          </div>
        )}
        {o && (
          <>
            <p className="mt-2 text-xs text-slate-400">Scope <span className="font-mono text-slate-200">{o.scope}</span> · archive destination <span className="font-mono text-slate-200" data-testid="text-archive-destination">{STORAGE_LABEL[o.storageMode] ?? o.storageMode} · {o.archiveDestination}</span> · captured {new Date(o.capturedAt).toLocaleString()}</p>
            <ul className="mt-3 divide-y divide-[#16324a]" data-testid="list-sources">
              {o.sources.map(s => (
                <li key={s.id} className="flex flex-wrap items-start justify-between gap-2 py-2" data-testid={`row-source-${s.id}`}>
                  <div className="min-w-0">
                    <p className="text-sm font-medium">{s.label}</p>
                    <p className="break-all font-mono text-[11px] text-slate-400">{s.destination}</p>
                    {s.limitation && <p className="mt-0.5 text-[11px] text-[#F2A900]">{s.limitation}</p>}
                  </div>
                  <div className="flex items-center gap-2 font-mono text-[11px]">
                    <span data-testid={`text-source-count-${s.id}`}>{s.count === null ? "count not reported" : `${s.count.toLocaleString()} rows`}{s.truncated ? " (truncated)" : ""}</span>
                    <span className={`rounded border px-1.5 uppercase ${STATUS_STYLE[s.status] ?? ""}`} data-testid={`status-source-${s.id}`}>{s.status}</span>
                  </div>
                </li>
              ))}
              {!o.sources.length && <li className="py-3 text-sm text-slate-400">The server reported no source adapters.</li>}
            </ul>
            {gaps.length > 0 && <p role="status" className="mt-2 flex items-center gap-1.5 text-xs text-[#F2A900]" data-testid="text-source-gaps"><AlertTriangle className="h-3.5 w-3.5" /> {gaps.length} source{gaps.length > 1 ? "s are" : " is"} unavailable or not collected right now. An archive made now would record these as gaps.</p>}
            {o.limitations.length > 0 && <ul className="mt-2 list-disc pl-5 text-[11px] text-slate-400" data-testid="list-limitations">{o.limitations.map((l, i) => <li key={i}>{l}</li>)}</ul>}
          </>
        )}
      </section>

      <ClockEvidence key={`clock-${identity}`} identity={identity} />
      <ActivityLog key={`act-${identity}`} identity={identity} />
      <ReceiptLog key={`rec-${identity}`} identity={identity} />
      <OwnedChains key={`chain-${identity}`} identity={identity} />

      <section className={panel} data-testid="panel-create">
        <h2 className="flex items-center gap-2 text-sm font-semibold uppercase tracking-wider text-slate-300"><Archive className="h-4 w-4 text-[#22D3EE]" /> Create immutable snapshot</h2>
        <div className="mt-2 grid gap-2 text-xs text-slate-400 md:grid-cols-2">
          <ul className="list-disc space-y-1 pl-5">
            <li>Bounded, owner-attributed audit projections and approved redacted native Hub log metadata (raw runtime messages excluded)</li>
            <li>Full owner AUR receipt rows</li>
            <li>Exact retained canonical evidence package JSON snapshots</li>
            <li>Owner project air-file metadata only, not the original XLSX bytes</li>
          </ul>
          <p>Stored as one JSON file on {o ? STORAGE_LABEL[o.storageMode] ?? o.storageMode : "the configured private store"}. Native Hub and hosted archives are stored separately and are never copied between each other automatically. Snapshots cannot be deleted here.</p>
        </div>
        {archiveStorageUnavailable && <p className="mt-2 text-xs text-amber-300" data-testid="text-archive-storage-unavailable">Snapshot creation is disabled until the archive destination configuration is available. Existing account evidence remains separate.</p>}
        {!confirming && save.kind !== "saving" && <button className={`${btn} mt-3`} onClick={() => setConfirming(true)} disabled={archiveStorageUnavailable} data-testid="button-create-archive"><Archive className="h-3.5 w-3.5" /> Create snapshot...</button>}
        {confirming && (
          <div className="mt-3 rounded border border-[#22D3EE]/40 bg-[#04101b] p-3 text-xs" data-testid="panel-confirm-create">
            <p>This writes a new stored file for your account only.{gaps.length > 0 && <span className="text-[#F2A900]"> {gaps.length} current source gap{gaps.length > 1 ? "s" : ""} will be recorded in it.</span>}</p>
            <div className="mt-2 flex gap-2">
              <button className={btn} disabled={archiveStorageUnavailable} onClick={() => void create()} data-testid="button-confirm-create">Create and store</button>
              <button className={btn} onClick={() => setConfirming(false)} data-testid="button-cancel-create">Cancel</button>
            </div>
          </div>
        )}
        {save.kind === "saving" && <p role="status" className="mt-3 text-xs text-cyan-200" data-testid="status-saving">Writing snapshot. Do not retry until this finishes.</p>}
        {save.kind === "saved" && (
          <div role="status" className="mt-3 rounded border border-emerald-500/50 bg-emerald-500/10 p-2 text-xs text-emerald-200" data-testid="status-saved">
            <p className="flex items-center gap-1.5"><CheckCircle2 className="h-3.5 w-3.5" /> Saved (HTTP 201). {save.rec.bytes.toLocaleString()} bytes, sha256 <span className="font-mono">{save.rec.sha256.slice(0, 16)}...</span></p>
            {save.rec.status === "retained-with-gaps" && <p className="mt-1 text-[#F2A900]">Retained with gaps: one or more sources were not captured.</p>}
            {!save.rec.auditEventRecorded && <p className="mt-1 text-[#F2A900]" data-testid="text-audit-event-missing">Archive retained, but the completion audit event was not recorded.</p>}
          </div>
        )}
        {save.kind === "unconfirmed" && (
          <div role="alert" className="mt-3 rounded border border-red-500/60 bg-red-500/10 p-2 text-xs text-red-300" data-testid="status-save-unconfirmed">
            Save not confirmed. {save.text} A file may or may not have been stored. Reload the history below before retrying.
          </div>
        )}
      </section>

      <section className={panel} data-testid="panel-history">
        <div className="flex flex-wrap items-start justify-between gap-2">
          <div>
            <h2 className="flex items-center gap-2 text-sm font-semibold uppercase tracking-wider text-slate-300"><HardDrive className="h-4 w-4 text-[#22D3EE]" /> Retained snapshots</h2>
            <p className="mt-1 text-xs text-slate-400">Latest {AUDIT_ARCHIVE_CAP} shown. Verify rereads the actual stored bytes on the server.</p>
          </div>
          <button className={btn} onClick={() => void list.refetch()} disabled={list.isFetching} data-testid="button-history-refresh"><RefreshCw className={`h-3.5 w-3.5 ${list.isFetching ? "animate-spin" : ""}`} /> Reload history</button>
        </div>
        {list.isLoading && <div className="mt-3 space-y-2" data-testid="status-history-loading">{[0, 1, 2].map(i => <div key={i} className="h-12 animate-pulse rounded bg-[#0b2236]" />)}</div>}
        {list.isError && (
          <div role="alert" className="mt-3 flex flex-wrap items-center gap-3 rounded border border-red-500/60 bg-red-500/10 p-2 text-sm text-red-300" data-testid="text-history-error">
            {list.error instanceof Error ? list.error.message : "Could not load archive history."}
            <button className={btn} onClick={() => void list.refetch()} data-testid="button-history-retry">Retry</button>
          </div>
        )}
        {list.data?.truncated && <p className="mt-2 text-xs text-[#F2A900]" data-testid="text-history-truncated">More snapshots exist than the latest {AUDIT_ARCHIVE_CAP} shown here.</p>}
        {list.isSuccess && !archives.length && <div className="mt-3 rounded border border-dashed border-[#1f4a6a] p-5 text-center text-sm text-slate-400" data-testid="status-history-empty">No snapshots retained for this account yet.</div>}
        {archives.length > 0 && (
          <ul className="mt-3 divide-y divide-[#16324a]" data-testid="list-archives">
            {archives.map(rec => {
              const v = verified[rec.id];
              return (
                <li key={rec.id} className="py-2.5" data-testid={`row-archive-${rec.id}`}>
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="min-w-0">
                      <p className="font-mono text-[11px] text-slate-300">{new Date(rec.createdAt).toLocaleString()} · {rec.bytes.toLocaleString()} bytes · {rec.sourceCount} sources</p>
                      <p className="break-all font-mono text-[10px] text-slate-500">sha256 {rec.sha256}</p>
                      <p className="mt-0.5 flex flex-wrap gap-1.5 font-mono text-[10px] uppercase">
                        <span className="rounded border border-[#22D3EE]/50 px-1.5 text-[#22D3EE]">{STORAGE_LABEL[rec.storageMode] ?? rec.storageMode}</span>
                        <span className={`rounded border px-1.5 ${rec.status === "retained-with-gaps" ? "border-[#F2A900]/60 text-[#F2A900]" : "border-emerald-500/50 text-emerald-300"}`}>{rec.status}</span>
                        {!rec.auditEventRecorded && <span className="rounded border border-[#F2A900]/60 px-1.5 text-[#F2A900]" data-testid={`text-no-audit-event-${rec.id}`}>completion audit event not recorded</span>}
                      </p>
                    </div>
                    <div className="flex flex-wrap gap-1.5">
                      <button className={btn} disabled={!!working} onClick={() => run(rec, "verify", () => verifyAuditArchive(rec.id), r => setVerified(m => ({ ...m, [rec.id]: r })))} data-testid={`button-verify-${rec.id}`}><ShieldQuestion className="h-3.5 w-3.5" /> Verify readback</button>
                      <button className={btn} disabled={!!working} onClick={() => run(rec, "download", () => readVerifiedArchive(rec), b => saveBlob(`audit-evidence-${rec.id}.json`, b))} data-testid={`button-download-${rec.id}`}><Download className="h-3.5 w-3.5" /> Download JSON</button>
                    </div>
                  </div>
                  {working?.startsWith(`${rec.id}:`) && <p role="status" className="mt-1 text-xs text-cyan-200">Reading stored bytes and checking SHA-256...</p>}
                  {v && (
                    <div className="mt-2 grid gap-1 rounded border border-[#16324a] bg-[#04101b] p-2 text-xs sm:grid-cols-3" data-testid={`panel-verify-${rec.id}`}>
                      <Check ok={v.checksumVerified} label="SHA-256 readback" detail={`${v.bytes.toLocaleString()} bytes reread ${new Date(v.checkedAt).toLocaleString()}`} testId={`text-checksum-${rec.id}`} />
                      <Check ok={v.signatureVerified} label="Signature" detail="Not verified. Snapshots are not signed." testId={`text-signature-${rec.id}`} />
                      <Check ok={v.receiptChainsVerified} label="Receipt chains" detail="Not verified by this check." testId={`text-chains-${rec.id}`} />
                      <p className="text-[11px] text-slate-500 sm:col-span-3">A matching checksum shows the stored file is unchanged since it was written. It is not a signature, a chain proof, or a compliance result.</p>
                    </div>
                  )}
                  {rowError?.id === rec.id && <p role="alert" className="mt-1 text-xs text-red-300" data-testid={`text-row-error-${rec.id}`}>{rowError?.text} Use the button again to retry.</p>}
                </li>
              );
            })}
          </ul>
        )}
      </section>
    </div>
  );
}

function Check({ ok, label, detail, testId }: { ok: boolean; label: string; detail: string; testId: string }) {
  return (
    <div className="flex items-start gap-1.5" data-testid={testId}>
      {ok ? <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0 text-emerald-400" /> : <XCircle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-red-400" />}
      <div><p className={ok ? "text-emerald-300" : "text-red-300"}>{label}: {ok ? "matches" : "not verified"}</p><p className="text-[11px] text-slate-500">{detail}</p></div>
    </div>
  );
}
