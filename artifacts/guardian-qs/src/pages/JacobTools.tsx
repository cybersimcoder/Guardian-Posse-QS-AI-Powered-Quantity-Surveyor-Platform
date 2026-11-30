import { useMemo, useState } from "react";
import { Link } from "wouter";
import routes from "@workspace/jacob-shell/routes";
import { JACOB_MODULES } from "@workspace/jacob-shell/areas";
import { GlobalNav } from "@/components/layout/GlobalNav";

export default function JacobTools() {
  const [query, setQuery] = useState("");
  const [area, setArea] = useState("");
  const [contextRoutes, setContextRoutes] = useState(false);
  const matches = useMemo(() => routes.filter(route =>
    (!area || route.module === area) &&
    (contextRoutes || !route.contextRequired) &&
    `${route.label} ${route.href}`.toLowerCase().includes(query.trim().toLowerCase()),
  ), [query, area, contextRoutes]);
  return <section className="space-y-6 max-w-6xl mx-auto" data-testid="jacob-tool-catalogue">
    <header className="space-y-2">
      <p className="text-xs uppercase tracking-widest text-muted-foreground">Jacob · tools</p>
      <h1 className="text-3xl font-semibold">Find the tool you need</h1>
      <p className="text-muted-foreground">The existing pages and controls, together in your workspace. Each tool keeps its own access checks.</p>
    </header>
    <div className="flex flex-wrap gap-3 items-end">
      <label className="flex-1 min-w-56 space-y-2">
        <span className="block text-sm">Search tools and pages</span>
        <input className="w-full rounded-lg border border-border bg-card p-3" type="search" autoComplete="off"
          value={query} onChange={event => setQuery(event.target.value)} placeholder="Search by name or workflow"
          data-testid="input-jacob-tool-search" />
      </label>
      <label className="space-y-2">
        <span className="block text-sm">Area</span>
        <select className="rounded-lg border border-border bg-card p-3" value={area} onChange={event => setArea(event.target.value)}>
          <option value="">All areas</option>
          <option value="guardian-qs">Workspace</option>
          {JACOB_MODULES.map(module => <option key={module.id} value={module.id}>{module.title}</option>)}
        </select>
      </label>
    </div>
    <label className="flex gap-2 text-sm text-muted-foreground">
      <input type="checkbox" checked={contextRoutes} onChange={event => setContextRoutes(event.target.checked)} />
      Show pages that require a selected project or record
    </label>
    <p className="text-sm text-muted-foreground" role="status">{matches.length} matching source routes. Search to narrow the list.</p>
    <div className="grid md:grid-cols-2 gap-3">
      {matches.slice(0, 60).map(route => <article key={route.href} className="rounded-lg border border-border p-4 space-y-1">
        {route.contextRequired ? <h2 className="font-medium">{route.label}</h2> : <h2 className="font-medium"><Link className="underline underline-offset-4" href={route.href}>{route.label}</Link></h2>}
        <p className="text-xs text-muted-foreground break-all">{route.href}</p>
        {route.contextRequired && <p className="text-xs text-muted-foreground">Open this from its existing project or record to preserve its context.</p>}
      </article>)}
    </div>
    {!matches.length && <p>No source routes match this search. The original Hub menus remain below.</p>}
    {matches.length > 60 && <p className="text-sm text-muted-foreground">Showing the first 60 matches. Refine the search or select an area.</p>}
    <details className="rounded-xl border border-border p-4">
      <summary className="cursor-pointer font-medium">Original Hub menus and controls</summary>
      <p className="text-sm text-muted-foreground py-3">Retained during consolidation, including existing account and administrator controls.</p>
      <GlobalNav />
      <Link className="inline-block mt-4 underline" href="/guardian-hub">Open the previous Hub reference</Link>
    </details>
  </section>;
}
