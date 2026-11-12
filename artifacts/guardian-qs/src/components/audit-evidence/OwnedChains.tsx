import { useEffect, useRef, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { CheckCircle2, Link2, RefreshCw, ShieldQuestion, XCircle } from "lucide-react";
import { auditLedgerKeys, chainVerified, listAuditChains, verifyOwnedAuditChain, type AuditOwnedChainVerification } from "@/lib/audit-evidence-api";
import { btn, panel, h2, Stamp, ErrorBox, Skeleton } from "./shared";

export function OwnedChains({ identity }: { identity: string }) {
  const q = useQuery({ queryKey: auditLedgerKeys.chains(identity), queryFn: ({ signal }) => listAuditChains(signal), staleTime: 30_000, refetchInterval: 60_000, refetchOnMount: "always" });
  const [results, setResults] = useState<Record<string, AuditOwnedChainVerification>>({});
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState<string | null>(null);
  const ctrl = useRef<AbortController | null>(null);
  useEffect(() => () => ctrl.current?.abort(), []);

  const verify = async (stream: string) => {
    ctrl.current?.abort();
    const c = new AbortController(); ctrl.current = c;
    setBusy(stream); setErrors(e => ({ ...e, [stream]: "" }));
    try {
      const v = await verifyOwnedAuditChain(stream, c.signal);
      if (!c.signal.aborted) setResults(m => ({ ...m, [stream]: v }));
    } catch (e) {
      if (!c.signal.aborted) setErrors(m => ({ ...m, [stream]: e instanceof Error ? e.message : "Verification request failed." }));
    } finally { if (!c.signal.aborted) setBusy(null); }
  };

  const chains = q.data?.chains ?? [];
  return (
    <section className={panel} data-testid="panel-chains">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <h2 className={h2}><Link2 className="h-4 w-4 text-[#22D3EE]" /> Audit HMAC chain streams</h2>
          <p className="mt-1 max-w-3xl text-xs text-slate-400">Streams containing your rows (max 50). Verification is manual and runs only on streams you solely own. Shared or mixed-actor streams cannot be verified from this account and no bypass is attempted.</p>
        </div>
        <button className={btn} onClick={() => void q.refetch()} disabled={q.isFetching} data-testid="button-chains-refresh"><RefreshCw className={`h-3.5 w-3.5 ${q.isFetching ? "animate-spin" : ""}`} /> Reload</button>
      </div>
      {q.isLoading && <Skeleton rows={2} testId="status-chains-loading" />}
      {q.isError && <ErrorBox error={q.error} onRetry={() => void q.refetch()} testId="text-chains-error" fallback="Could not load chain streams." />}
      {q.data?.truncated && <p className="mt-2 text-xs text-[#F2A900]" data-testid="text-chains-truncated">More streams exist than are listed here.</p>}
      {q.isSuccess && !chains.length && <div className="mt-3 rounded border border-dashed border-[#1f4a6a] p-5 text-center text-sm text-slate-400" data-testid="status-chains-empty">No chained audit streams for this account.</div>}
      {chains.length > 0 && (
        <ul className="mt-3 divide-y divide-[#16324a]" data-testid="list-chains">
          {chains.map(c => {
            const v = results[c.stream]; const ok = chainVerified(v);
            return (
              <li key={c.stream} className="py-2.5" data-testid={`row-chain-${c.stream}`}>
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="min-w-0"><p className="break-all font-mono text-xs text-slate-200">{c.stream}</p><p className="text-[11px] text-slate-500">{c.count.toLocaleString()} rows · latest #{c.latestId}</p></div>
                  {c.verificationAvailable
                    ? <button className={btn} disabled={!!busy} onClick={() => void verify(c.stream)} data-testid={`button-verify-chain-${c.stream}`}><ShieldQuestion className="h-3.5 w-3.5" /> {busy === c.stream ? "Verifying..." : "Verify stream"}</button>
                    : <span className="rounded border border-[#F2A900]/60 px-1.5 font-mono text-[10px] uppercase text-[#F2A900]" data-testid={`text-chain-unavailable-${c.stream}`}>verification unavailable: shared or mixed-actor stream</span>}
                </div>
                {v && (
                  <div className={`mt-2 rounded border p-2 text-xs ${ok ? "border-emerald-500/50 bg-emerald-500/10" : "border-red-500/50 bg-red-500/5"}`} data-testid={`panel-chain-result-${c.stream}`}>
                    <p className={`flex items-center gap-1.5 ${ok ? "text-emerald-300" : "text-red-300"}`} data-testid={`text-chain-verdict-${c.stream}`}>
                      {ok ? <CheckCircle2 className="h-3.5 w-3.5" /> : <XCircle className="h-3.5 w-3.5" />}
                      {ok ? "Chain verified" : "Not verified"} · verdict {v.verdict} · valid {String(v.valid)} · {v.count} rows{v.truncated ? " · truncated" : ""}
                    </p>
                    {!ok && v.verdict === "verified" && <p className="mt-1 text-[#F2A900]">Server verdict alone is insufficient: an empty, invalid or truncated check is not treated as success.</p>}
                    <p className="mt-1 text-slate-400">{v.reason}</p>
                    <div className="mt-1 flex flex-wrap gap-3 text-[11px] text-slate-500">checked <Stamp iso={v.checkedAt} /> scope {v.scope}</div>
                  </div>
                )}
                {errors[c.stream] && <p role="alert" className="mt-1 text-xs text-red-300" data-testid={`text-chain-error-${c.stream}`}>{errors[c.stream]} Not verified.</p>}
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}
