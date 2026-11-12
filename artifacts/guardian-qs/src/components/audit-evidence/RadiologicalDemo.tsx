import { useEffect, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { AlertTriangle, Atom, CheckCircle2, FlaskConical, RefreshCw, ShieldQuestion, XCircle } from "lucide-react";
import {
  RADIOLOGICAL_DEFAULTS, RadiologicalApiError, createRadiologicalRun, getRadiologicalRun, listRadiologicalRuns, radiologicalKeys,
  type RadiologicalDemoInput, type RadiologicalEvidenceRun,
} from "@/lib/radiological-evidence-api";
import { btn, panel, h2, Hash, ErrorBox, Skeleton, Stamp } from "./shared";

const FIELDS: { key: keyof RadiologicalDemoInput; label: string; unit: string; step: string }[] = [
  { key: "grossCounts", label: "Gross counts", unit: "counts", step: "1" },
  { key: "backgroundCounts", label: "Background counts", unit: "counts", step: "1" },
  { key: "sampleMinutes", label: "Sample count time", unit: "min", step: "0.1" },
  { key: "backgroundMinutes", label: "Background count time", unit: "min", step: "0.1" },
  { key: "efficiency", label: "Detector efficiency", unit: "c/d", step: "0.01" },
  { key: "areaCm2", label: "Probe / smear area", unit: "cm2", step: "1" },
];

const fmt = (n: number | undefined | null, d = 3) => (typeof n === "number" && Number.isFinite(n) ? Number(n.toFixed(d)).toLocaleString(undefined, { maximumFractionDigits: d }) : "n/a");

type Draft = Record<keyof RadiologicalDemoInput, string>;
const toDraft = (i: RadiologicalDemoInput): Draft => Object.fromEntries(Object.entries(i).map(([k, v]) => [k, String(v)])) as Draft;

export function RadiologicalDemo({ identity }: { identity: string }) {
  const qc = useQueryClient();
  const [draft, setDraft] = useState<Draft>(toDraft(RADIOLOGICAL_DEFAULTS));
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [recheck, setRecheck] = useState<{ id: string; run?: RadiologicalEvidenceRun; error?: string; busy: boolean } | null>(null);

  const runs = useQuery({ queryKey: radiologicalKeys.runs(identity), queryFn: ({ signal }) => listRadiologicalRuns(signal), refetchOnMount: "always", staleTime: 30_000, retry: false });

  const create = useMutation({
    mutationKey: radiologicalKeys.mutation(identity),
    mutationFn: (input: RadiologicalDemoInput) => createRadiologicalRun(input),
    retry: false,
    onSuccess: run => { setSelectedId(run.id); setRecheck(null); qc.setQueryData(radiologicalKeys.run(identity, run.id), run); },
    onSettled: () => { void qc.invalidateQueries({ queryKey: ["audit-evidence", identity] }); },
  });

  // Cancel scoped work on identity change / unmount.
  useEffect(() => () => {
    void qc.cancelQueries({ queryKey: ["audit-evidence", identity, "radiological-demo"] });
    qc.getMutationCache().findAll({ mutationKey: radiologicalKeys.mutation(identity) }).forEach(m => qc.getMutationCache().remove(m));
  }, [identity, qc]);

  const list = runs.data?.runs ?? [];
  const selected = (selectedId && list.find(r => r.id === selectedId)) || (create.data && create.data.id === selectedId ? create.data : null) || list[0] || null;
  const parsed: RadiologicalDemoInput = {
    grossCounts: Number(draft.grossCounts), backgroundCounts: Number(draft.backgroundCounts),
    sampleMinutes: Number(draft.sampleMinutes), backgroundMinutes: Number(draft.backgroundMinutes),
    efficiency: Number(draft.efficiency), areaCm2: Number(draft.areaCm2),
  };
  const invalid = FIELDS.filter(f => draft[f.key].trim() === "" || !Number.isFinite(parsed[f.key]) || parsed[f.key] < 0 || ((f.key === "sampleMinutes" || f.key === "backgroundMinutes" || f.key === "areaCm2" || f.key === "efficiency") && parsed[f.key] <= 0) || (f.key === "efficiency" && parsed[f.key] > 1));

  const doRecheck = async (id: string) => {
    setRecheck({ id, busy: true });
    try {
      const run = await getRadiologicalRun(id);
      qc.setQueryData(radiologicalKeys.run(identity, id), run);
      setRecheck(r => (r?.id === id ? { id, run, busy: false } : r));
    } catch (e) {
      setRecheck(r => (r?.id === id ? { id, error: e instanceof Error ? e.message : "Recheck failed.", busy: false } : r));
    }
  };

  const err = create.error;
  const uncertain = err instanceof RadiologicalApiError && err.persistenceUnknown;

  return (
    <section className={`${panel} border-[#22D3EE]/40`} data-testid="panel-radiological-demo">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <h2 className={h2}><Atom className="h-4 w-4 text-[#22D3EE]" /> Traceable calculation: surface activity</h2>
          <p className="mt-1 max-w-3xl text-xs text-slate-400">Each run is computed on the server and written with its audit rows and AUR receipts. The result below never appears without the evidence that produced it.</p>
        </div>
        <span className="rounded border border-[#F2A900]/70 bg-[#F2A900]/10 px-2 py-1 font-mono text-[10px] uppercase tracking-wider text-[#F2A900]" data-testid="badge-synthetic">Synthetic demonstration</span>
      </div>
      <p role="note" className="mt-2 flex items-start gap-1.5 rounded border border-[#F2A900]/40 bg-[#F2A900]/5 p-2 text-[11px] text-[#F2A900]" data-testid="text-demo-disclaimer">
        <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" /> Synthetic demonstration inputs, not site data. Not calibration evidence, not an MDA determination, and not an authorized release decision. Hash linkage is a SHA-256 consistency check only, not a signature, HMAC or trusted time attestation.
      </p>

      <div className="mt-4 grid gap-4 lg:grid-cols-[minmax(0,320px)_1fr]">
        <form className="space-y-2" onSubmit={e => { e.preventDefault(); if (!invalid.length && !create.isPending) create.mutate(parsed); }} data-testid="form-radiological">
          {FIELDS.map(f => (
            <label key={f.key} className="grid grid-cols-[1fr_110px] items-center gap-2 text-xs text-slate-400">
              <span>{f.label} <span className="font-mono text-[10px] text-slate-500">{f.unit}</span></span>
              <input type="number" step={f.step} value={draft[f.key]} onChange={e => setDraft(d => ({ ...d, [f.key]: e.target.value }))}
                className={`rounded border bg-[#04101b] px-2 py-1 text-right font-mono text-xs text-slate-100 outline-none focus:border-[#22D3EE] ${invalid.includes(f) ? "border-red-500/70" : "border-[#1f4a6a]"}`}
                aria-invalid={invalid.includes(f)} data-testid={`input-${f.key}`} />
            </label>
          ))}
          {invalid.length > 0 && <p className="text-[11px] text-red-300" data-testid="text-input-invalid">Check: {invalid.map(f => f.label).join(", ")}. Times, area and efficiency must be positive; efficiency at most 1.</p>}
          <div className="flex flex-wrap gap-2 pt-1">
            <button type="submit" className={`${btn} border-[#22D3EE]/60`} disabled={!!invalid.length || create.isPending} data-testid="button-run-calculation"><FlaskConical className="h-3.5 w-3.5" /> {create.isPending ? "Recording..." : "Calculate and record"}</button>
            <button type="button" className={btn} onClick={() => setDraft(toDraft(RADIOLOGICAL_DEFAULTS))} disabled={create.isPending} data-testid="button-reset-defaults">Reset defaults</button>
          </div>
          {create.isPending && <p role="status" className="text-xs text-cyan-200" data-testid="status-run-pending">Writing run, audit rows and receipts. Do not retry until this finishes (30 s cap).</p>}
          {create.isSuccess && <p role="status" className="flex items-center gap-1.5 text-xs text-emerald-300" data-testid="status-run-saved"><CheckCircle2 className="h-3.5 w-3.5" /> Stored (HTTP 201). Activity and receipt logs refreshed.</p>}
          {create.isError && (
            <div role="alert" className="rounded border border-red-500/60 bg-red-500/10 p-2 text-xs text-red-300" data-testid={uncertain ? "status-run-uncertain" : "status-run-error"}>
              {uncertain ? <strong>Persistence unknown. </strong> : <strong>Not stored. </strong>}{err instanceof Error ? err.message : "Request failed."}
              {uncertain && <button type="button" className={`${btn} ml-2`} onClick={() => void runs.refetch()} data-testid="button-uncertain-reload">Reload history</button>}
            </div>
          )}
        </form>

        <div className="min-w-0">
          {runs.isLoading && <Skeleton rows={4} testId="status-radiological-loading" />}
          {runs.isError && <ErrorBox error={runs.error} onRetry={() => void runs.refetch()} testId="text-radiological-error" fallback="Could not load radiological runs." />}
          {runs.isSuccess && !selected && (
            <div className="rounded border border-dashed border-[#1f4a6a] p-6 text-center text-sm text-slate-400" data-testid="status-radiological-empty">
              No runs recorded for this account yet. Defaults reproduce 200 net cpm, 800 dpm, 13.333 Bq.
            </div>
          )}
          {selected && <RunDetail run={selected} recheck={recheck?.id === selected.id ? recheck : null} onRecheck={() => void doRecheck(selected.id)} />}
        </div>
      </div>

      <div className="mt-4 border-t border-[#16324a] pt-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <p className="text-[11px] uppercase tracking-wider text-slate-400">Stored runs (newest 20, persisted server-side)</p>
          <button className={btn} onClick={() => void runs.refetch()} disabled={runs.isFetching} data-testid="button-radiological-refresh"><RefreshCw className={`h-3.5 w-3.5 ${runs.isFetching ? "animate-spin" : ""}`} /> Reload</button>
        </div>
        {list.length > 0 && (
          <ul className="mt-2 max-h-56 divide-y divide-[#16324a] overflow-auto rounded border border-[#16324a]" data-testid="list-radiological-runs">
            {list.map(r => (
              <li key={r.id}>
                <button type="button" onClick={() => setSelectedId(r.id)} className={`flex w-full flex-wrap items-center justify-between gap-2 px-2.5 py-1.5 text-left font-mono text-[11px] hover:bg-[#0b2236] ${selected?.id === r.id ? "bg-[#0b2236] text-[#22D3EE]" : "text-slate-300"}`} data-testid={`row-radiological-${r.id}`}>
                  <span>{new Date(r.createdAt).toLocaleString()} · {fmt(r.output.activityDpm, 1)} dpm · {r.steps.length} steps</span>
                  <span className="text-slate-500">{r.digest.slice(0, 12)}...</span>
                </button>
              </li>
            ))}
          </ul>
        )}
      </div>
    </section>
  );
}

function RunDetail({ run, recheck, onRecheck }: { run: RadiologicalEvidenceRun; recheck: { run?: RadiologicalEvidenceRun; error?: string; busy: boolean } | null; onRecheck: () => void }) {
  const i = run.input, o = run.output;
  const v = recheck?.run?.verification ?? run.verification;
  const formulas = [
    ["Gross rate", `${fmt(i.grossCounts, 0)} / ${fmt(i.sampleMinutes)} min`, `${fmt(o.grossCpm)} cpm`],
    ["Background rate", `${fmt(i.backgroundCounts, 0)} / ${fmt(i.backgroundMinutes)} min`, `${fmt(o.backgroundCpm)} cpm`],
    ["Net rate", `${fmt(o.grossCpm)} - ${fmt(o.backgroundCpm)}`, `${fmt(o.netCpm)} cpm`],
    ["Activity", `${fmt(o.netCpm)} / ${fmt(i.efficiency, 4)}`, `${fmt(o.activityDpm)} dpm`],
    ["Activity (SI)", `${fmt(o.activityDpm)} / 60`, `${fmt(o.activityBq)} Bq`],
    ["Normalized", `${fmt(o.activityDpm)} x 100 / ${fmt(i.areaCm2)} cm2`, `${fmt(o.normalizedDpm100cm2)} dpm/100cm2`],
  ];
  return (
    <div className="space-y-3" data-testid={`panel-run-${run.id}`}>
      <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
        <div className="text-slate-400">Run <span className="font-mono text-slate-200" data-testid="text-run-id">{run.id}</span> <Stamp iso={run.createdAt} /></div>
        <button className={btn} onClick={onRecheck} disabled={recheck?.busy} data-testid="button-recheck-run"><ShieldQuestion className="h-3.5 w-3.5" /> {recheck?.busy ? "Rechecking..." : "Recheck stored run"}</button>
      </div>
      <table className="w-full font-mono text-[11px]" data-testid="table-formulas">
        <tbody className="divide-y divide-[#16324a]">
          {formulas.map(([k, f, r]) => (
            <tr key={k}><td className="py-1 pr-2 font-sans text-slate-400">{k}</td><td className="py-1 pr-2 text-slate-300">{f}</td><td className="py-1 text-right text-[#22D3EE]" data-testid={`text-out-${k}`}>{r}</td></tr>
          ))}
        </tbody>
      </table>
      <Hash label="run digest" value={run.digest} testId="text-run-digest" />

      <div className={`rounded border p-2 text-xs ${v.valid ? "border-emerald-500/40 bg-emerald-500/5" : "border-red-500/50 bg-red-500/10"}`} data-testid="panel-verification">
        <p className="flex items-center gap-1.5">
          {v.valid ? <CheckCircle2 className="h-3.5 w-3.5 text-emerald-400" /> : <XCircle className="h-3.5 w-3.5 text-red-400" />}
          <span className={v.valid ? "text-emerald-300" : "text-red-300"} data-testid="text-sequence-verdict">Hash sequence {v.valid ? "consistent" : "NOT consistent"} across {v.count} step{v.count === 1 ? "" : "s"}</span>
          <span className="font-mono text-[10px] text-slate-500">scope {v.scope}</span>
        </p>
        <p className="mt-1 flex items-center gap-1.5 text-[#F2A900]" data-testid="text-signature-status"><XCircle className="h-3.5 w-3.5" /> Signature: not verified. No signature, HMAC or time attestation is claimed.</p>
        {recheck?.run && <p className="mt-1 text-cyan-200" data-testid="text-recheck-done">Rechecked from database just now.</p>}
        {recheck?.error && <p role="alert" className="mt-1 text-red-300" data-testid="text-recheck-error">{recheck.error} Use the button again to retry.</p>}
      </div>

      <ol className="space-y-2" data-testid="list-run-steps">
        {(recheck?.run?.steps ?? run.steps).map(s => (
          <li key={s.sequence} className="rounded border border-[#16324a] bg-[#04101b] p-2" data-testid={`row-step-${s.sequence}`}>
            <div className="flex flex-wrap items-baseline justify-between gap-2 text-xs">
              <p><span className="font-mono text-[#22D3EE]">#{s.sequence}</span> <span className="font-mono text-slate-300">{s.eventType}</span> <span className="text-slate-400">{s.summary}</span></p>
              <p className="font-mono text-[10px] text-slate-400">audit <span className="text-slate-200" data-testid={`text-audit-id-${s.sequence}`}>{s.auditEventId ?? "not recorded"}</span> · AUR <span className="text-slate-200" data-testid={`text-receipt-serial-${s.sequence}`}>{s.receiptSerial ?? "not recorded"}</span></p>
            </div>
            <div className="mt-1 grid gap-1 md:grid-cols-2">
              <Hash label="hash" value={s.hash} testId={`text-step-hash-${s.sequence}`} />
              <Hash label="previous hash" value={s.previousHash} />
            </div>
          </li>
        ))}
      </ol>
      {run.limitations.length > 0 && <ul className="list-disc pl-5 text-[11px] text-slate-400" data-testid="list-run-limitations">{run.limitations.map((l, k) => <li key={k}>{l}</li>)}</ul>}
    </div>
  );
}
