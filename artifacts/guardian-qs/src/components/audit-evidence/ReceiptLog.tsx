import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Receipt, RefreshCw } from "lucide-react";
import { auditLedgerKeys, listAuditReceipts } from "@/lib/audit-evidence-api";
import { btn, panel, h2, Stamp, Hash, ErrorBox, Skeleton, Pager } from "./shared";

export function ReceiptLog({ identity }: { identity: string }) {
  const [stack, setStack] = useState<(number | null)[]>([null]);
  const beforeId = stack[stack.length - 1];
  const q = useQuery({ queryKey: auditLedgerKeys.receipts(identity, beforeId), queryFn: ({ signal }) => listAuditReceipts(beforeId, signal), staleTime: 30_000, refetchInterval: beforeId == null ? 60_000 : false, refetchOnMount: "always" });
  const receipts = q.data?.receipts ?? [];
  return (
    <section className={panel} data-testid="panel-receipts">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <h2 className={h2}><Receipt className="h-4 w-4 text-[#22D3EE]" /> AUR receipts</h2>
          <p className="mt-1 max-w-3xl text-xs text-slate-400">Your account's receipt rows with their stored hashes. This is a filtered selection, not the complete receipt chain. "Keyed" means a tag was recorded; it is not a verified signature. Audit HMAC streams are verified separately below.</p>
        </div>
        <button className={btn} onClick={() => void q.refetch()} disabled={q.isFetching} data-testid="button-receipts-refresh"><RefreshCw className={`h-3.5 w-3.5 ${q.isFetching ? "animate-spin" : ""}`} /> Reload</button>
      </div>
      {q.data?.limitation && <p className="mt-2 text-[11px] text-[#F2A900]" data-testid="text-receipts-limitation">{q.data.limitation}</p>}
      {q.isLoading && <Skeleton rows={3} testId="status-receipts-loading" />}
      {q.isError && <ErrorBox error={q.error} onRetry={() => void q.refetch()} testId="text-receipts-error" fallback="Could not load AUR receipts." />}
      {q.isSuccess && !receipts.length && <div className="mt-3 rounded border border-dashed border-[#1f4a6a] p-5 text-center text-sm text-slate-400" data-testid="status-receipts-empty">No AUR receipts for this account on this page.</div>}
      {receipts.length > 0 && (
        <ol className="mt-3 max-h-[32rem] divide-y divide-[#16324a] overflow-auto rounded border border-[#16324a]" data-testid="list-receipts">
          {receipts.map(r => (
            <li key={r.id} className="grid gap-2 p-2.5 md:grid-cols-[220px_1fr]" data-testid={`row-receipt-${r.id}`}>
              <div className="text-xs">
                <p className="font-mono text-slate-200">serial {r.serial} · {r.eventType}</p>
                <p className="break-all font-mono text-[10px] text-slate-500">resource {r.resourceId}</p>
                <div className="mt-1"><Stamp iso={r.issuedAt} /></div>
                <p className="mt-1 flex flex-wrap gap-1 font-mono text-[10px] uppercase">
                  <span className="rounded border border-[#1f4a6a] px-1.5 text-slate-300">{r.outcome}</span>
                  <span className={`rounded border px-1.5 ${r.keyed ? "border-[#22D3EE]/50 text-[#22D3EE]" : "border-[#F2A900]/60 text-[#F2A900]"}`} data-testid={`text-keyed-${r.id}`}>{r.keyed ? "keyed (signature not verified)" : "unkeyed"}</span>
                </p>
              </div>
              <div className="space-y-1">
                <Hash label="action hash" value={r.actionHash} testId={`text-action-hash-${r.id}`} />
                <Hash label="tag" value={r.tag} testId={`text-tag-${r.id}`} />
                <Hash label="previous tag" value={r.previousTag} />
              </div>
            </li>
          ))}
        </ol>
      )}
      {(q.isSuccess || stack.length > 1) && <Pager prefix="receipts" depth={stack.length - 1} next={q.data?.nextBeforeId} busy={q.isFetching} onNewest={() => setStack([null])} onOlder={() => q.data?.nextBeforeId != null && setStack(s => [...s, q.data!.nextBeforeId])} />}
    </section>
  );
}
