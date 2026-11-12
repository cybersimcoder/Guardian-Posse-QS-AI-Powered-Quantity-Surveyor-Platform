import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { ListTree, RefreshCw } from "lucide-react";
import { auditLedgerKeys, listAuditActivity, AUDIT_PAGE_SIZE } from "@/lib/audit-evidence-api";
import { btn, panel, h2, Stamp, ErrorBox, Skeleton, Pager } from "./shared";

export function ActivityLog({ identity }: { identity: string }) {
  const [stack, setStack] = useState<(number | null)[]>([null]);
  const beforeId = stack[stack.length - 1];
  const q = useQuery({ queryKey: auditLedgerKeys.activity(identity, beforeId), queryFn: ({ signal }) => listAuditActivity(beforeId, signal), staleTime: 30_000, refetchInterval: beforeId == null ? 60_000 : false, refetchOnMount: "always" });
  const events = q.data?.events ?? [];
  return (
    <section className={panel} data-testid="panel-activity">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <h2 className={h2}><ListTree className="h-4 w-4 text-[#22D3EE]" /> Account audit log</h2>
          <p className="mt-1 text-xs text-slate-400">Top-level audit rows attributed to your account, {AUDIT_PAGE_SIZE} per page, newest first. Integrity state is what the server reports per row; it is not a chain verification.</p>
        </div>
        <button className={btn} onClick={() => void q.refetch()} disabled={q.isFetching} data-testid="button-activity-refresh"><RefreshCw className={`h-3.5 w-3.5 ${q.isFetching ? "animate-spin" : ""}`} /> Reload</button>
      </div>
      {q.data && <p className="mt-1 font-mono text-[10px] text-slate-500" data-testid="text-activity-scope">scope {q.data.scope}</p>}
      {q.isLoading && <Skeleton rows={4} testId="status-activity-loading" />}
      {q.isError && <ErrorBox error={q.error} onRetry={() => void q.refetch()} testId="text-activity-error" fallback="Could not load account activity." />}
      {q.isSuccess && !events.length && <div className="mt-3 rounded border border-dashed border-[#1f4a6a] p-5 text-center text-sm text-slate-400" data-testid="status-activity-empty">No audit rows for this account on this page.</div>}
      {events.length > 0 && (
        <div className="mt-3 max-h-[28rem] overflow-auto rounded border border-[#16324a]">
          <table className="w-full text-left text-xs" data-testid="table-activity">
            <thead className="sticky top-0 bg-[#0b2236] text-[10px] uppercase tracking-wider text-slate-400"><tr><th className="p-2">Recorded</th><th className="p-2">Event</th><th className="p-2">Request</th><th className="p-2">Chain stream</th><th className="p-2">Integrity</th></tr></thead>
            <tbody className="divide-y divide-[#16324a]">
              {events.map(e => (
                <tr key={e.id} className="align-top" data-testid={`row-activity-${e.id}`}>
                  <td className="p-2"><Stamp iso={e.createdAt} /></td>
                  <td className="p-2"><span className="font-mono text-slate-200">{e.eventType}</span><span className="block text-[10px] text-slate-500">#{e.id}</span></td>
                  <td className="break-all p-2 font-mono text-[11px] text-slate-300">{e.method ?? "-"} {e.path ?? "path not recorded"}{e.statusCode != null && <span className="ml-1 text-slate-500">HTTP {e.statusCode}</span>}</td>
                  <td className="break-all p-2 font-mono text-[11px] text-slate-400">{e.chainStream ?? "not chained"}</td>
                  <td className="p-2"><span className="rounded border border-[#1f4a6a] px-1.5 font-mono text-[10px] uppercase text-slate-300" data-testid={`text-integrity-${e.id}`}>{e.integrityState}</span></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      {(q.isSuccess || stack.length > 1) && <Pager prefix="activity" depth={stack.length - 1} next={q.data?.nextBeforeId} busy={q.isFetching} onNewest={() => setStack([null])} onOlder={() => q.data?.nextBeforeId != null && setStack(s => [...s, q.data!.nextBeforeId])} />}
    </section>
  );
}
