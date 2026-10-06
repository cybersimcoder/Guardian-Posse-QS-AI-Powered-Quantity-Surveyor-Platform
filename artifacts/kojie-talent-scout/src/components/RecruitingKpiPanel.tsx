import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { fetchRecruitingKpis } from "@/lib/recruitingKpis";
import { ownerKey } from "@/lib/recruiting-forward-plan";
import { useSession } from "@/lib/auth";

const value = (n: number | null | undefined) => n == null ? "Unavailable" : n.toLocaleString();
const pct = (n: number | null | undefined) => n == null ? "Not measured" : `${n.toFixed(1)}%`;

export function RecruitingKpiPanel() {
  useSession(); // Re-key immediately when the signed-in owner changes.
  const actor = ownerKey();
  const [days, setDays] = useState(30);
  const query = useQuery({
    queryKey: ["recruiting-kpis", actor, days],
    queryFn: ({ signal }) => fetchRecruitingKpis(days, signal),
    enabled: !!actor, staleTime: 15_000, refetchInterval: 60_000, retry: false,
  });
  const data = query.data;
  const historical = query.isError || query.fetchStatus === "paused";
  return (
    <section className="my-5 rounded-xl border border-border bg-card p-4 space-y-4" aria-label="Recruiting KPIs">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="font-semibold text-lg">Recorded recruiting KPIs</h2>
          <p className="text-xs text-muted-foreground">Your personnel records and pipeline outcomes; no global job-board totals.</p>
        </div>
        <div className="flex items-center gap-2">
          <label className="text-xs">Activity window{" "}
            <select aria-label="KPI activity window" value={days} onChange={e => setDays(Number(e.target.value))}
              className="rounded border border-border bg-background p-1.5">
              {[7, 30, 90].map(n => <option key={n} value={n}>Last {n} days</option>)}
            </select>
          </label>
          <button type="button" onClick={() => void query.refetch()} disabled={query.isFetching}
            className="rounded border border-border px-2 py-1.5 text-xs disabled:opacity-50">Refresh KPIs</button>
        </div>
      </div>
      {query.isPending && <p role="status" className="text-sm">Reading recruiting records…</p>}
      {query.isError && <p role="alert" className="text-sm text-destructive">
        {(query.error as Error).message}. {data ? "Retained snapshot is historical, not current." : "Counts are unavailable, not zero."}
      </p>}
      {query.fetchStatus === "paused" && <p className="text-xs text-amber-500">Read paused; any retained snapshot is historical.</p>}
      {data && <div className={`space-y-4 ${historical ? "opacity-60" : ""}`}>
        <p className="text-xs text-muted-foreground">Snapshot: {new Date(data.capturedAt).toLocaleString()}. Window applies to additions and saved positions only; other counts describe current stored state.</p>
        <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
          {[
            ["Personnel database additions", value(data.personnelAdditions), `New person records in ${days} days; ${value(data.personnelTotal)} total records. Duplicates are not automatically merged.`],
            ["Positions identified", value(data.positionsIdentified), `External positions you saved in ${days} days, not every imported job or Scout brief.`],
            ["Positions posted", value(data.positionsPosted), "Your currently open/published postings approved for the public job board."],
            ["Win total / win rate", `${value(data.wins)} / ${pct(data.winPercent)}`, `Current hired pipeline cards ÷ (hired + rejected cards). ${value(data.losses)} rejected; no closed outcomes means no rate.`],
          ].map(([label, number, basis]) => <div key={label} className="rounded-lg border border-border p-3">
            <h3 className="text-xs text-muted-foreground">{label}</h3>
            <p className="my-1 text-xl font-semibold">{number}</p>
            <p className="text-xs text-muted-foreground">{basis}</p>
          </div>)}
        </div>
        <div className="flex flex-wrap gap-4 text-xs text-muted-foreground">
          <span>Welfare / maintenance contacts: <strong>not separately recorded</strong>.</span>
          <span>Individuals proposed to clients: <strong>not separately recorded</strong>; drafts and shortlists do not count.</span>
        </div>
        <h3 className="font-semibold text-sm">Prospect source score &amp; utilization</h3>
        <p className="text-xs text-muted-foreground">Score = hired ÷ closed pipeline cards attributed to a person’s recorded source × 100. Utilization = share of all personnel records. These are observational signals, not causal ROI; subscription spend, free/paid status, and attributable value are not recorded.</p>
        {data.sourceState === "unavailable" ? <p className="text-sm text-amber-500">Source attribution unavailable; no rankings can be calculated.</p> :
          data.sources.length === 0 ? <p className="text-sm text-muted-foreground">No attributed personnel records yet.</p> :
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead><tr className="border-b border-border">{["Recorded source", "People", "Utilization", "Wins / closed", "Source score", "Rough financial ROI"].map(h => <th key={h} scope="col" className="p-2">{h}</th>)}</tr></thead>
                <tbody>{data.sources.map(s => <tr key={s.source} className="border-b border-border">
                  <td className="p-2">{s.source}</td><td className="p-2">{s.people}</td>
                  <td className="p-2">{data.personnelTotal ? pct(100 * s.people / data.personnelTotal) : "Not measured"}</td>
                  <td className="p-2">{s.wins} / {s.closed}</td><td className="p-2">{pct(s.score)}</td>
                  <td className="p-2">Not measured — cost &amp; value needed</td>
                </tr>)}</tbody>
              </table>
              {data.sourcesTruncated && <p className="mt-2 text-xs text-amber-500">Top 50 sources by personnel count shown; counts and utilization denominators cover the full owner scope.</p>}
            </div>}
      </div>}
    </section>
  );
}
