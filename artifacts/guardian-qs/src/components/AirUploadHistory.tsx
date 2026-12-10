import { useEffect, useRef, useState } from "react";
import { useInfiniteQuery, useQueryClient } from "@tanstack/react-query";
import { ChevronDown, Database, Download, FileJson, FolderOpen, RefreshCw, Table2 } from "lucide-react";
import { useAuth } from "@/lib/authContext";
import { AIR_MONITORS } from "@/lib/air-monitoring";
import { AIR_PAGE, getAirCalculation, listAirUploads, parseAirSnapshot, readVerifiedOriginal, saveBlob, type AirUploadRecord, type SavedAirSnapshot } from "@/lib/air-project-api";

const sci = (v: number | null | undefined) => (v === null || v === undefined || !Number.isFinite(v) ? "—" : v.toExponential(3));

export const airUploadsKey = (identity: string, projectId: number) => ["air-uploads", identity, projectId] as const;

export function useAirIdentity() {
  const { userId, userEmail } = useAuth();
  const identity = userId || userEmail || "anonymous";
  const qc = useQueryClient();
  const last = useRef(identity);
  useEffect(() => {
    if (last.current !== identity) { qc.removeQueries({ queryKey: ["air-uploads"] }); last.current = identity; }
  }, [identity, qc]);
  return identity;
}

const STORAGE_LABEL: Record<string, string> = { "hub-local": "Hub-local disk", "hosted-private": "Hosted private storage" };

export default function AirUploadHistory({ projectId, onOpen, reloadToken = 0 }: { projectId: number; onOpen: (file: File, rec: AirUploadRecord) => void; reloadToken?: number }) {
  const identity = useAirIdentity();
  const [rowError, setRowError] = useState<{ id: string; text: string } | null>(null);
  const [working, setWorking] = useState<string | null>(null);
  const [viewing, setViewing] = useState<{ id: string; snap: SavedAirSnapshot } | null>(null);
  const [monitorFilter, setMonitorFilter] = useState("");
  const [buildingFilter, setBuildingFilter] = useState("");
  const scope = useRef(0);
  useEffect(() => { scope.current++; setViewing(null); setRowError(null); setWorking(null); setMonitorFilter(""); setBuildingFilter(""); }, [identity, projectId]);
  useEffect(() => () => { scope.current++; }, []);
  const q = useInfiniteQuery({
    queryKey: airUploadsKey(identity, projectId),
    queryFn: ({ pageParam }) => listAirUploads(projectId, pageParam),
    initialPageParam: 0,
    getNextPageParam: (last, pages) => (last.hasMore ? pages.length * AIR_PAGE : undefined),
    refetchOnMount: "always",
    staleTime: 30_000,
    refetchInterval: 60_000,
  });
  const refetchRef = useRef(q.refetch); refetchRef.current = q.refetch;
  useEffect(() => { if (reloadToken) void refetchRef.current(); }, [reloadToken]);
  const rows = [...new Map((q.data?.pages.flatMap(p => p.uploads) ?? []).map(r => [r.id, r])).values()];
  const mode = q.data?.pages[0]?.storageMode;
  const buildings = [...new Set(rows.map(r => r.building).filter((v): v is string => !!v))].sort();
  const groupedRows = buildingFilter ? rows.filter(r => buildingFilter === "unassigned" ? !r.building : `building:${r.building}` === buildingFilter) : rows;
  const visibleRows = monitorFilter ? groupedRows.filter(r => r.monitorId === monitorFilter) : groupedRows;
  const assignedMonitors = AIR_MONITORS.filter(id => groupedRows.some(r => r.monitorId === id));

  const run = async <T,>(rec: AirUploadRecord, kind: string, fetcher: () => Promise<T>, use: (v: T) => void) => {
    const mine = ++scope.current;
    setWorking(`${rec.id}:${kind}`); setRowError(null);
    try { const v = await fetcher(); if (mine === scope.current) use(v); }
    catch (e) { if (mine === scope.current) setRowError({ id: rec.id, text: e instanceof Error ? e.message : "Request failed." }); }
    finally { if (mine === scope.current) setWorking(null); }
  };
  const toggleView = (rec: AirUploadRecord) => {
    if (viewing?.id === rec.id) { setViewing(null); return; }
    setViewing(null);
    void run(rec, "view", async () => parseAirSnapshot(await getAirCalculation(projectId, rec.id), rec), snap => setViewing({ id: rec.id, snap }));
  };
  const btn = "inline-flex items-center gap-1.5 rounded border border-[#1f4a6a] bg-[#0b2236] px-2 py-1 text-xs hover:border-[#22D3EE] disabled:opacity-40";

  return (
    <section className="min-w-0 rounded-lg border border-[#16324a] bg-[#071827]/80 p-4" data-testid="panel-air-history">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 className="flex items-center gap-2 text-sm font-semibold uppercase tracking-wider text-slate-300"><Database className="h-4 w-4 text-[#22D3EE]" /> Saved originals and calculation drafts</h2>
          <p className="mt-1 max-w-3xl text-xs text-slate-400">Private to this project. Each record keeps the exact original workbook bytes plus the unapproved calculation snapshot saved with it.
            {mode && <> Current storage target: <span className="font-mono text-slate-200" data-testid="text-storage-mode">{STORAGE_LABEL[mode] ?? mode}</span>.</>} Records are never copied automatically between hub-local and hosted storage.</p>
        </div>
        <button className={btn} onClick={() => void q.refetch()} disabled={q.isFetching} data-testid="button-history-refresh"><RefreshCw className={`h-3.5 w-3.5 ${q.isFetching ? "animate-spin" : ""}`} /> Reload</button>
      </div>

      {!q.isLoading && !q.isError && <div className="mt-4" data-testid="monitor-roster">
        <h3 className="text-sm font-semibold">This project’s monitors and buildings</h3>
        <p className="mt-1 text-xs text-slate-400" data-testid="text-monitor-coverage">{assignedMonitors.length} monitor aliases represented by {groupedRows.length} saved downloads in loaded history{buildingFilter ? " for this building filter" : ""}. There is no required project monitor count: use 3, 4, 6, 7, all 13, or another subset. Building count is separate from monitor count. This is not reporting-period completeness or instrument verification.{q.hasNextPage && " Older records remain: load older history to include them."}</p>
        <label className="mt-3 block text-xs text-slate-300">Filter by building
          <select data-testid="select-history-building" className="ml-2 max-w-full rounded border border-[#1f4a6a] bg-[#0b2236] p-2" value={buildingFilter}
            onChange={e => { setBuildingFilter(e.target.value); setMonitorFilter(""); }}>
            <option value="">All buildings / groups</option>
            {buildings.map(building => <option key={building} value={`building:${building}`}>{building}</option>)}
            {rows.some(r => !r.building) && <option value="unassigned">Building not recorded</option>}
          </select>
        </label>
        <div className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-4 lg:grid-cols-7">
          {assignedMonitors.map(id => {
            const records = groupedRows.filter(r => r.monitorId === id);
            const latest = records[0];
            return <button key={id} type="button" data-testid={`monitor-card-${id}`}
              aria-pressed={monitorFilter === id} onClick={() => setMonitorFilter(monitorFilter === id ? "" : id)}
              className={`min-w-0 rounded border p-2 text-left text-xs ${monitorFilter === id ? "border-cyan-300 bg-cyan-950" : "border-[#1f4a6a] bg-[#0b2236]"}`}>
              <span className="block font-semibold text-cyan-100">{id}</span>
              <span className="block text-slate-300">{records.length ? `${records.length} saved download${records.length === 1 ? "" : "s"}` : "No loaded saved download"}</span>
              {latest && <span className="mt-1 block break-words text-slate-400">{[latest.building, latest.location].filter(Boolean).join(" · ") || "Building not recorded"}<br />{latest.startDate} {latest.endDate && `– ${latest.endDate}`}</span>}
            </button>;
          })}
        </div>
        <div className="mt-2 flex flex-wrap gap-2 items-center">
          <button type="button" className={btn} onClick={() => { setMonitorFilter(""); setBuildingFilter(""); }} data-testid="button-all-monitors">Show all project downloads ({rows.length})</button>
          {monitorFilter && <span className="text-xs text-slate-300">Showing {monitorFilter} only</span>}
        </div>
        {rows.some(r => !AIR_MONITORS.includes(r.monitorId ?? "")) && <p className="mt-2 text-xs text-amber-200">Some older records have no recognized monitor assignment. They remain in all downloads; no identity was guessed.</p>}
      </div>}

      {q.isLoading && <div className="mt-3 space-y-2" data-testid="status-history-loading">{[0, 1, 2].map(i => <div key={i} className="h-10 animate-pulse rounded bg-[#0b2236]" />)}</div>}
      {q.isError && (
        <div role="alert" className="mt-3 flex flex-wrap items-center gap-3 rounded border border-red-500/60 bg-red-500/10 p-2 text-sm text-red-300" data-testid="text-history-error">
          {q.error instanceof Error ? q.error.message : "Could not load saved uploads."}
          <button className={btn} onClick={() => void q.refetch()} data-testid="button-history-retry">Retry</button>
        </div>
      )}
      {!q.isLoading && !q.isError && !rows.length && (
        <div className="mt-3 rounded border border-dashed border-[#1f4a6a] p-5 text-center text-sm text-slate-400" data-testid="status-history-empty">
          No saved originals yet. Open a raw iCAM workbook, assign it, review the daily table, then use <span className="text-slate-200">Save original + calculation draft</span>.
        </div>
      )}
      {rows.length > 0 && (
        <ul className="mt-3 divide-y divide-[#16324a]" data-testid="list-air-history">
          {visibleRows.map(rec => (
            <li key={rec.id} className="py-2.5" data-testid={`row-air-upload-${rec.id}`}>
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="min-w-0">
                  <p className="break-all text-sm font-medium">{rec.filename}</p>
                  <p className="text-xs text-cyan-100">{rec.monitorId ?? "Monitor not recorded"} · {rec.building || "Building not recorded"} · {rec.location || "Location not recorded"}{rec.instrumentSerial && ` · source serial ${rec.instrumentSerial}`}{rec.startDate && ` · ${rec.startDate} – ${rec.endDate ?? "?"}`}</p>
                  <p className="font-mono text-[11px] text-slate-400">{new Date(rec.createdAt).toLocaleString()} · {rec.bytes.toLocaleString()} bytes · sha256 {rec.sha256.slice(0, 16)}…</p>
                  <p className="mt-0.5 flex flex-wrap gap-1.5 text-[10px] font-mono uppercase">
                    <span className="rounded border border-[#22D3EE]/50 px-1.5 text-[#22D3EE]">{STORAGE_LABEL[rec.storageMode] ?? rec.storageMode}</span>
                    <span className="rounded border border-[#F2A900]/60 px-1.5 text-[#F2A900]">Project draft · unapproved</span>
                  </p>
                </div>
                <div className="flex flex-wrap gap-1.5">
                  <button className={btn} disabled={!!working} data-testid={`button-open-${rec.id}`} onClick={() => run(rec, "open", () => readVerifiedOriginal(projectId, rec), f => onOpen(f, rec))}><FolderOpen className="h-3.5 w-3.5" /> Open in intake</button>
                  <button className={btn} disabled={!!working} data-testid={`button-download-original-${rec.id}`} onClick={() => run(rec, "orig", () => readVerifiedOriginal(projectId, rec), f => saveBlob(rec.filename, f))}><Download className="h-3.5 w-3.5" /> Original</button>
                  <button className={btn} disabled={!!working} data-testid={`button-download-calc-${rec.id}`} onClick={() => run(rec, "calc", () => getAirCalculation(projectId, rec.id), j => saveBlob(`project-draft-unapproved-${rec.filename.replace(/\.xlsx$/i, "")}-calculation.json`, new Blob([j], { type: "application/json" })))}><FileJson className="h-3.5 w-3.5" /> Calculation JSON</button>
                  <button className={btn} disabled={!!working} aria-expanded={viewing?.id === rec.id} data-testid={`button-view-calc-${rec.id}`} onClick={() => toggleView(rec)}><Table2 className="h-3.5 w-3.5" /> View table <ChevronDown className={`h-3 w-3 transition-transform ${viewing?.id === rec.id ? "rotate-180" : ""}`} /></button>
                </div>
              </div>
              {working?.startsWith(`${rec.id}:`) && <p role="status" className="mt-1 text-xs text-cyan-200">Reading and verifying SHA-256…</p>}
              {viewing?.id === rec.id && <SavedTable snap={viewing.snap} />}
              {rowError?.id === rec.id && <p role="alert" className="mt-1 text-xs text-red-300" data-testid={`text-row-error-${rec.id}`}>{rowError.text} Use the button again to retry.</p>}
            </li>
          ))}
        </ul>
      )}
      {!rows.length && !q.isLoading && !q.isError && <p className="mt-3 text-xs text-slate-400">The roster grows as you save individual monitor downloads. Unused monitors are not treated as missing.</p>}
      {monitorFilter && !visibleRows.length && <p className="mt-3 text-sm text-slate-400">No saved downloads for {monitorFilter} in loaded history. Assign and save this monitor’s individual workbook above.</p>}
      {q.hasNextPage && <button className={`${btn} mt-3`} disabled={q.isFetchingNextPage} onClick={() => void q.fetchNextPage()} data-testid="button-load-older">{q.isFetchingNextPage ? "Loading…" : "Load older"}</button>}
    </section>
  );
}

function SavedTable({ snap }: { snap: SavedAirSnapshot }) {
  const rc = snap.rawContext;
  return (
    <div className="mt-2 rounded border border-[#F2A900]/40 bg-[#04101b] p-3" data-testid="panel-saved-calc">
      <p className="font-mono text-[10px] uppercase tracking-[0.18em] text-[#F2A900]">Saved calculation · version 1 · unapproved · read-only</p>
      <p className="mt-1 text-xs text-slate-400">Method: <span className="text-slate-200">{snap.method}</span> (unvalidated trial, not the original workbook formulas) · generated {snap.generatedAt}
        {rc?.serial && <> · serial {rc.serial}</>}{rc?.alphaField && <> · {rc.alphaField} / {rc.betaField}</>}{rc?.assignment?.location && <> · location {rc.assignment.location} (operator-entered)</>}</p>
      <p className="break-all font-mono text-[10px] text-slate-500">source sha256 {snap.sourceSha256} (matches saved original record)</p>
      <p className="mt-1 text-[11px] text-slate-500">Browser-computed snapshot shown as stored; not recomputed by the server. To work from the source, open the original and re-assign it.</p>
      <div className="mt-2 max-h-72 overflow-auto"><table className="w-full min-w-[560px] text-xs" data-testid="table-saved-daily">
        <thead><tr><th className="p-1.5 text-left">Date</th><th className="p-1.5 text-left">Location</th><th className="p-1.5 text-right">Alpha DAC-h</th><th className="p-1.5 text-right">Beta DAC-h</th><th className="p-1.5 text-right">Samples</th><th className="p-1.5 text-left">Flags</th></tr></thead>
        <tbody>{snap.daily.map((d, i) => <tr key={i}><td className="p-1.5 font-mono">{String(d.date)}</td><td className="p-1.5">{String(d.location)}</td><td className="p-1.5 text-right font-mono">{sci(d.alpha)}</td><td className="p-1.5 text-right font-mono">{sci(d.beta)}</td><td className="p-1.5 text-right font-mono">{String(d.samples)}</td><td className="p-1.5 text-[#F2A900]">{Array.isArray(d.flags) ? d.flags.join("; ") : ""}</td></tr>)}
          {!snap.daily.length && <tr><td colSpan={6} className="p-2 text-slate-500">Snapshot contains no daily rows.</td></tr>}</tbody>
      </table></div>
    </div>
  );
}
