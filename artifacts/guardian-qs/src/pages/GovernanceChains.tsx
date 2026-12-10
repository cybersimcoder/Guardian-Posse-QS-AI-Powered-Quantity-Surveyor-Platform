import { useMemo, useState } from "react";
import { Link } from "wouter";
import catalogueJson from "@/data/governance-chain-catalogue.json";
import { HubGovernanceTelemetry } from "@/components/HubGovernanceTelemetry";
import { NativeBridgeResults } from "@/components/NativeBridgeResults";
import { LocalHubOperatorSession } from "@/components/LocalHubOperatorSession";
import { isOfflineMode } from "@/lib/authContext";
import { getApiBase } from "@/lib/api";
import { resolveHubUrl } from "@/lib/hubUrl";

export type CatalogueEntry = {
  id: string; name: string; path: string; aliases: string[]; component: string; source: string;
  category: "governance" | "verigate" | "runtime" | "domain"; evidenceBasis: "source-reference";
  external?: boolean; routeTemplates?: string[]; requiresContext?: boolean;
};
type Catalogue = { schema: string; evidenceBasis: string; entries: CatalogueEntry[]; excludedDynamicRoutes: number };
export const PAGE_SIZE = 24;
const CATS = ["all", "governance", "verigate", "runtime", "domain"] as const;

export function filterEntries(entries: CatalogueEntry[], q: string, cat: string) {
  const n = q.trim().toLowerCase();
  return entries.filter(e => (cat === "all" || e.category === cat) &&
    (!n || [e.name, e.path, ...(e.routeTemplates ?? []), e.component, e.source, ...(e.aliases ?? [])].join(" ").toLowerCase().includes(n)));
}

export function ChainDirectory({ catalogue }: { catalogue: Catalogue }) {
  const [q, setQ] = useState("");
  const [cat, setCat] = useState<string>("all");
  const [page, setPage] = useState(0);
  const list = useMemo(() => filterEntries(catalogue.entries, q, cat), [catalogue, q, cat]);
  const pages = Math.max(1, Math.ceil(list.length / PAGE_SIZE));
  const cur = Math.min(page, pages - 1);
  const shown = list.slice(cur * PAGE_SIZE, (cur + 1) * PAGE_SIZE);
  return (
    <section aria-labelledby="gc-dir" className="space-y-3">
      <h2 id="gc-dir" className="text-lg font-bold">Route directory</h2>
      <p className="rounded border border-amber-800/50 bg-amber-950/20 p-3 text-xs text-amber-100" data-testid="gc-source-notice">
        Source-reference inventory only. {catalogue.entries.length} route destinations; {catalogue.excludedDynamicRoutes} dynamic routes excluded.
        These are not verified chains or receipts, nothing here is live-verified, and the catalogue does not prove the linked pages' APIs are scoped.
        Limitation: existing destination APIs are not validated or admitted by this directory, and context routes require a selection. Entries are CRTA-related source destinations; counts are not verified chain totals.
      </p>
      <div className="flex flex-wrap gap-2">
        <input aria-label="Search routes" data-testid="gc-search" value={q} onChange={e => { setQ(e.target.value); setPage(0); }}
          placeholder="Search name, path, alias, component" className="min-w-[16rem] flex-1 rounded border border-slate-700 bg-slate-950 px-3 py-2 text-sm" />
        {CATS.map(c => (
          <button key={c} type="button" data-testid={`gc-filter-${c}`} aria-pressed={cat === c} onClick={() => { setCat(c); setPage(0); }}
            className={`rounded border px-3 py-2 text-xs ${cat === c ? "border-cyan-500 bg-cyan-950/50 text-cyan-200" : "border-slate-700 text-slate-300"}`}>{c}</button>
        ))}
      </div>
      <p className="text-xs text-slate-400" data-testid="gc-count" aria-live="polite">{list.length} of {catalogue.entries.length} destinations · showing {list.length === 0 ? 0 : cur * PAGE_SIZE + 1}-{cur * PAGE_SIZE + shown.length} · <a href="#gc-live" className="underline" data-testid="gc-skip-live">Skip to live panels</a></p>
      {list.length === 0 ? (
        <div className="rounded border border-dashed border-slate-700 p-6 text-sm text-slate-300" data-testid="gc-empty">
          No route destinations match this search and filter.{" "}
          <button type="button" className="underline" onClick={() => { setQ(""); setCat("all"); setPage(0); }}>Clear filters</button>
        </div>
      ) : (
        <ul className="grid gap-2 md:grid-cols-2">
          {shown.map(e => (
            <li key={e.id} className="rounded border border-slate-800 bg-slate-900/50 p-3" data-testid={`gc-card-${e.id}`}>
              {e.external ? (
                <a href={resolveHubUrl(e.path)} className="font-semibold text-cyan-300 hover:underline" data-testid={`gc-link-${e.id}`}>{e.name}</a>
              ) : (
                <Link href={e.requiresContext ? "/dashboard" : e.path} className="font-semibold text-cyan-300 hover:underline" data-testid={`gc-link-${e.id}`}>{e.name}</Link>
              )}
              {e.external && <span className="ml-2 rounded border border-slate-600 px-1.5 text-[10px] text-slate-300" data-testid={`gc-external-${e.id}`}>separate artifact; may be unavailable on a native installation</span>}
              {e.requiresContext && <p className="text-[11px] text-amber-200" data-testid={`gc-context-${e.id}`}>Requires project context: opens the Guardian QS project list (/dashboard); pick a QS project first. This is separate from local Governor project IDs.</p>}
              {(e.routeTemplates?.length ?? 0) > 0 && <p className="font-mono text-[10px] text-slate-500">{e.routeTemplates!.join(" , ")}</p>}
              <p className="font-mono text-[11px] text-slate-400">{e.path} · {e.component}</p>
              <p className="text-[11px] text-slate-500">{e.source} · {e.category}</p>
              <span className="mt-1 inline-block rounded border border-slate-700 px-2 py-0.5 text-[10px] text-slate-300">Source reference, not live verification</span>
            </li>
          ))}
        </ul>
      )}
      {list.length > PAGE_SIZE && (
        <nav aria-label="Directory pages" className="flex items-center gap-3 text-xs">
          <button type="button" data-testid="gc-prev" disabled={cur === 0} onClick={() => setPage(cur - 1)} className="rounded border border-slate-700 px-3 py-2 disabled:opacity-40">Previous</button>
          <span data-testid="gc-page">Page {cur + 1} of {pages}</span>
          <button type="button" data-testid="gc-next" disabled={cur >= pages - 1} onClick={() => setPage(cur + 1)} className="rounded border border-slate-700 px-3 py-2 disabled:opacity-40">Next</button>
        </nav>
      )}
    </section>
  );
}

function Body({ local }: { local: boolean }) {
  return (
    <main className="min-h-[100dvh] bg-[#06101c] p-4 text-slate-100 md:p-8">
      <div className="mx-auto max-w-5xl space-y-5">
        <h1 className="text-2xl font-bold">Governance Chains</h1>
        <section className="rounded border border-amber-400/35 bg-amber-400/5 p-4" data-testid="governance-inference-workflow">
          <h2 className="text-lg font-semibold text-white">Start with a recorded inference</h2>
          <p className="mt-1 text-sm text-slate-300">On the activated Hub: check the model, run a bounded synthetic inference, then verify its retained receipt and governance record. A cloud session does not substitute for local execution or VeriGate receiver admission.</p>
          <Link href="/spiderclaw-agent-hub?tab=audit" className="mt-3 inline-block rounded bg-amber-300 px-4 py-2 text-sm font-semibold text-slate-950">Open inference and governance workflow</Link>
        </section>
        <nav aria-label="Related" className="flex flex-wrap gap-3 text-xs">
          <Link href="/verigate-admission" className="rounded border border-cyan-800 px-3 py-2 text-cyan-300">VeriGate admission preparation</Link>
          <Link href="/verigate-sovereign-bridge" className="rounded border border-cyan-800 px-3 py-2 text-cyan-300">VeriGate Sovereign Bridge</Link>
          <Link href="/hub-governance" className="rounded border border-cyan-800 px-3 py-2 text-cyan-300">Hub Governance</Link>
          <a href="#gc-live" className="rounded border border-cyan-800 px-3 py-2 text-cyan-300" data-testid="gc-jump-live">Jump to live panels</a>
        </nav>
        <p className="rounded border border-amber-800/50 bg-amber-950/20 p-3 text-xs text-amber-100" data-testid="gc-api-source">
          Reading API at {typeof window === "undefined" ? getApiBase() : `${window.location.origin}${getApiBase()}`}/api.{" "}
          {local ? "Native Hub build: local Hub API and authorized local account only."
            : "Hosted build: live panels below describe the configured cloud API, not your physical Mac."}
        </p>
        <ChainDirectory catalogue={catalogueJson as Catalogue} />
        <h2 id="gc-live" tabIndex={-1} className="text-lg font-bold">Live panels (existing authenticated sources)</h2>
        <NativeBridgeResults />
        <HubGovernanceTelemetry />
      </div>
    </main>
  );
}

export default function GovernanceChains() {
  return isOfflineMode ? <LocalHubOperatorSession><Body local /></LocalHubOperatorSession> : <Body local={false} />;
}
