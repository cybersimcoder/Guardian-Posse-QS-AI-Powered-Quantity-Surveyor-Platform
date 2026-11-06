import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { getApiBase } from "@/lib/api";
import { bridgeEvidence } from "@/lib/evcBridge";
import SiteMeta from "@/components/SiteMeta";
import {
  Shield, Search, AlertTriangle, ChevronDown, ChevronRight,
  Radio, ExternalLink, TrendingUp, FileText, CheckCircle2, Skull,
} from "lucide-react";

const API_BASE = getApiBase();

const SEVERITY_COLORS: Record<string, string> = {
  critical: "text-red-400 bg-red-500/10 border-red-500/25",
  high:     "text-orange-400 bg-orange-500/10 border-orange-500/25",
  medium:   "text-[#FFB800] bg-[#FFB800]/10 border-[#FFB800]/25",
  low:      "text-emerald-400 bg-emerald-500/10 border-emerald-500/25",
};
const FRAMEWORK_COLORS: Record<string, string> = {
  CMMC:       "text-primary border-primary/30 bg-primary/8",
  FedRAMP:    "text-violet-400 border-violet-400/30 bg-violet-400/8",
  IEC62443:   "text-emerald-400 border-emerald-400/30 bg-emerald-400/8",
  "NIST800-53":"text-sky-400 border-sky-400/30 bg-sky-400/8",
};

interface KevStats { total: number; recent_7d: number; ransomware: number; critical_controls: number }
interface KevItem {
  cve_id: string; vendor_project: string; product: string; vuln_name: string;
  date_added: string | null; short_description: string; required_action: string;
  due_date: string | null; known_ransomware: boolean; fetched_at: string;
}
interface KevControl { framework: string; control_id: string; control_name: string; severity: string }

async function fetchJson<T>(url: string): Promise<T> {
  const response = await fetch(url);
  const payload = await response.json().catch(() => null) as ({ error?: string } & T) | null;
  if (!response.ok) {
    throw new Error(payload?.error || `CISA KEV service returned HTTP ${response.status}`);
  }
  if (!payload) {
    throw new Error("CISA KEV service returned an empty response");
  }
  return payload;
}

function ControlRow({ cveId }: { cveId: string }) {
  const { data, isLoading, isError } = useQuery<{ controls: KevControl[] }>({
    queryKey: ["kev-controls", cveId],
    queryFn: () => fetchJson(`${API_BASE}/api/kev/catalog/${cveId}/controls`),
    staleTime: 30 * 60 * 1000,
  });
  if (isLoading) return <div className="py-4 text-xs text-muted-foreground font-mono animate-pulse">Loading controls…</div>;
  if (isError) return <div className="py-4 text-xs text-red-400 font-mono">Control mappings are temporarily unavailable.</div>;
  if (!data?.controls?.length) return <div className="py-4 text-xs text-muted-foreground font-mono">No control mappings indexed yet.</div>;

  const bySeverity: Record<string, KevControl[]> = {};
  for (const c of data.controls) {
    (bySeverity[c.severity] ??= []).push(c);
  }
  const order = ["critical", "high", "medium", "low"];

  return (
    <div className="py-3 space-y-3">
      <div className="text-[10px] font-mono font-bold uppercase tracking-widest text-muted-foreground mb-2">
        Candidate control suggestions — not a compliance determination
      </div>
      {order.map(sev => {
        const items = bySeverity[sev];
        if (!items?.length) return null;
        return (
          <div key={sev}>
            <div className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold uppercase border mb-2 ${SEVERITY_COLORS[sev] ?? ""}`}>
              {sev}
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
              {items.map(c => (
                <div key={`${c.framework}:${c.control_id}`}
                  className={`flex items-center gap-2 px-2.5 py-1.5 rounded-lg border text-xs font-mono ${FRAMEWORK_COLORS[c.framework] ?? "text-foreground border-border"}`}>
                  <span className="font-bold">{c.framework}</span>
                  <span className="opacity-50">·</span>
                  <span>{c.control_id}</span>
                  <span className="text-muted-foreground truncate">{c.control_name}</span>
                </div>
              ))}
            </div>
          </div>
        );
      })}
    </div>
  );
}

function KevRow({ item }: { item: KevItem }) {
  const [open, setOpen] = useState(false);

  function handleToggle() {
    const nowOpen = !open;
    setOpen(nowOpen);
    // Bridge KEV review as threat-intel evidence (EVBR-CR GP-#1458, inbound)
    if (nowOpen) {
      void bridgeEvidence({
        controlId:    "SI.L2-3.14.3",
        artifact:     `${item.cve_id}: ${item.vuln_name.slice(0, 100)}`,
        artifactType: "note",
        author:       "CISA KEV Catalog",
        note:         `Catalogue review only: ${item.cve_id} — ${item.vendor_project}/${item.product}. Ransomware: ${item.known_ransomware}. Source due date: ${item.due_date ?? "N/A"}. No asset match, completed scan, delivery confirmation or mitigation established.`,
        source:       "kev-catalog",
        sourcePage:   "kev-catalog",
      });
    }
  }

  return (
    <>
      <tr
        className="border-b border-border/40 hover:bg-card/60 transition-colors cursor-pointer"
        onClick={handleToggle}
      >
        <td className="px-4 py-3 align-top">
          <div className="flex items-center gap-2">
            {open ? <ChevronDown className="w-3.5 h-3.5 text-primary shrink-0" /> : <ChevronRight className="w-3.5 h-3.5 text-muted-foreground shrink-0" />}
            <span className="font-mono text-xs font-bold text-primary">{item.cve_id}</span>
          </div>
        </td>
        <td className="px-4 py-3 align-top text-xs text-muted-foreground hidden sm:table-cell">
          {item.vendor_project} · {item.product}
        </td>
        <td className="px-4 py-3 align-top">
          <div className="text-xs text-foreground leading-relaxed line-clamp-2">{item.vuln_name}</div>
          {item.known_ransomware && (
            <span className="inline-flex items-center gap-1 mt-1 px-1.5 py-0.5 rounded text-[10px] font-bold text-red-400 bg-red-500/10 border border-red-500/20">
              <Skull className="w-2.5 h-2.5" /> Ransomware
            </span>
          )}
        </td>
        <td className="px-4 py-3 align-top text-xs text-muted-foreground font-mono hidden md:table-cell whitespace-nowrap">
          {item.date_added ? new Date(item.date_added).toLocaleDateString() : "—"}
        </td>
        <td className="px-4 py-3 align-top text-xs text-muted-foreground font-mono hidden lg:table-cell whitespace-nowrap">
          {item.due_date ? new Date(item.due_date).toLocaleDateString() : "—"}
        </td>
      </tr>
      {open && (
        <tr className="bg-card/40 border-b border-border/40">
          <td colSpan={5} className="px-8 pb-4">
            <div className="text-xs text-muted-foreground leading-relaxed mb-3 pt-2">
              {item.short_description}
            </div>
            {item.required_action && (
              <div className="flex items-start gap-2 text-xs text-[#FFB800] mb-3 bg-[#FFB800]/5 border border-[#FFB800]/15 rounded-lg px-3 py-2">
                <AlertTriangle className="w-3.5 h-3.5 shrink-0 mt-0.5" />
                <span><span className="font-bold">Required Action:</span> {item.required_action}</span>
              </div>
            )}
            <ControlRow cveId={item.cve_id} />
          </td>
        </tr>
      )}
    </>
  );
}

export default function KevCatalog() {
  const [q, setQ] = useState("");
  const [debouncedQ, setDebouncedQ] = useState("");
  const [page, setPage] = useState(1);

  const handleSearch = (v: string) => {
    setQ(v);
    clearTimeout((window as any)._kevDebounce);
    (window as any)._kevDebounce = setTimeout(() => { setDebouncedQ(v); setPage(1); }, 350);
  };

  const { data: stats } = useQuery<KevStats>({
    queryKey: ["kev-stats"],
    queryFn: () => fetchJson(`${API_BASE}/api/kev/stats`),
    staleTime: 5 * 60 * 1000,
  });

  const {
    data,
    isLoading,
    isError: catalogUnavailable,
    error: catalogError,
  } = useQuery<{ items: KevItem[]; total: number; page: number; limit: number }>({
    queryKey: ["kev-catalog", debouncedQ, page],
    queryFn: async () => {
      const params = new URLSearchParams({ page: String(page), limit: "50" });
      if (debouncedQ) params.set("q", debouncedQ);
      return fetchJson(`${API_BASE}/api/kev/catalog?${params}`);
    },
    staleTime: 5 * 60 * 1000,
  });

  const { data: threatFeed } = useQuery<{ items: any[] }>({
    queryKey: ["kev-threats-feed"],
    queryFn: () => fetchJson(`${API_BASE}/api/kev/threats/feed`),
    staleTime: 15 * 60 * 1000,
  });

  const totalPages = data ? Math.ceil(data.total / (data.limit ?? 50)) : 1;

  return (
    <>
      <SiteMeta
        title="CISA KEV Catalog · gpcybersecurity.com Hot Relay | Guardian Posse"
        description="Live CISA Known Exploited Vulnerabilities catalog with automatic CMMC L2, FedRAMP, and IEC 62443 control mapping. Powered by the gpcybersecurity.com hot relay."
        path="/kev-catalog"
      />

      <div className="max-w-7xl mx-auto px-4 sm:px-6 py-10 space-y-10">
        {/* Header */}
        <div className="space-y-3">
          <div className="flex items-center gap-2">
            <span className="flex items-center gap-1.5 px-3 py-1 rounded-full bg-[#FFB800]/10 border border-[#FFB800]/25 text-[#FFB800] text-[10px] font-mono font-bold uppercase tracking-widest">
              <Radio className="w-3 h-3 animate-pulse" />
              gpcybersecurity.com · Hot Relay · Live
            </span>
          </div>
          <h1 className="text-4xl font-display font-bold text-foreground">
            CISA KEV Catalog
          </h1>
          <p className="text-muted-foreground max-w-2xl leading-relaxed">
             Imported global threat intelligence with candidate CMMC Level 2, FedRAMP
             and NIST control suggestions. Catalogue counts are not affected-system counts.
             Installed versions, exposure, applicable obligations and mitigation evidence require separate review.
          </p>
        </div>

        {catalogUnavailable && (
          <div
            role="alert"
            className="flex items-start gap-3 rounded-xl border border-red-500/30 bg-red-500/10 px-4 py-3 text-sm text-red-200"
          >
            <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-red-400" />
            <div>
              <div className="font-semibold">CISA KEV data is temporarily unavailable.</div>
              <div className="mt-1 text-xs text-red-200/75">
                {catalogError instanceof Error ? catalogError.message : "The catalog service could not be reached. Please try again."}
              </div>
            </div>
          </div>
        )}

        {/* Stats row */}
        {stats && (
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
            {[
              { label: "Total KEVs",         value: stats.total.toLocaleString(),            color: "text-foreground",   icon: Shield },
              { label: "Added This Week",    value: `+${stats.recent_7d}`,                   color: "text-red-400",      icon: TrendingUp },
              { label: "Ransomware-Linked",  value: stats.ransomware.toLocaleString(),        color: "text-orange-400",   icon: Skull },
              { label: "Legacy Control Flags", value: stats.critical_controls.toLocaleString(), color: "text-[#FFB800]", icon: AlertTriangle },
            ].map(s => (
              <div key={s.label} className="rounded-2xl border border-border/50 bg-card/60 p-4">
                <s.icon className={`w-4 h-4 mb-2 ${s.color}`} />
                <div className={`text-2xl font-bold font-mono ${s.color}`}>{s.value}</div>
                <div className="text-xs text-muted-foreground mt-1">{s.label}</div>
              </div>
            ))}
          </div>
        )}

        {/* Search */}
        <div className="relative max-w-lg">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
          <input
            value={q}
            onChange={e => handleSearch(e.target.value)}
            placeholder="Search by CVE ID, vendor, or product…"
            className="w-full pl-10 pr-4 py-2.5 rounded-xl border border-border bg-card text-sm text-foreground placeholder:text-muted-foreground focus:border-primary/50 focus:outline-none focus:ring-1 focus:ring-primary/30 transition"
          />
        </div>

        {/* Table */}
        <div className="rounded-2xl border border-border/50 bg-card/40 overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-border/50 bg-card/80">
                  <th className="px-4 py-3 text-left text-[10px] font-mono font-bold uppercase tracking-widest text-muted-foreground">CVE ID</th>
                  <th className="px-4 py-3 text-left text-[10px] font-mono font-bold uppercase tracking-widest text-muted-foreground hidden sm:table-cell">Vendor · Product</th>
                  <th className="px-4 py-3 text-left text-[10px] font-mono font-bold uppercase tracking-widest text-muted-foreground">Vulnerability</th>
                  <th className="px-4 py-3 text-left text-[10px] font-mono font-bold uppercase tracking-widest text-muted-foreground hidden md:table-cell">Added</th>
<th className="px-4 py-3 text-left text-[10px] font-mono font-bold uppercase tracking-widest text-muted-foreground hidden lg:table-cell">Source Due Date</th>
                </tr>
              </thead>
              <tbody>
                {isLoading ? (
                  Array.from({ length: 8 }).map((_, i) => (
                    <tr key={i} className="border-b border-border/30">
                      <td colSpan={5} className="px-4 py-3">
                        <div className="h-4 bg-card rounded animate-pulse" />
                      </td>
                    </tr>
                  ))
                ) : catalogUnavailable ? (
                  <tr>
                    <td colSpan={5} className="px-4 py-16 text-center text-sm text-red-300">
                      Catalog records could not be loaded.
                    </td>
                  </tr>
                ) : data?.items?.length ? (
                  data.items.map(item => <KevRow key={item.cve_id} item={item} />)
                ) : (
                  <tr>
                    <td colSpan={5} className="px-4 py-16 text-center">
                      <div className="text-muted-foreground text-sm">
                        {debouncedQ ? `No KEVs matching "${debouncedQ}"` : "KEV catalog loading… check back in 60s after first ingest."}
                      </div>
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
          {/* Pagination */}
          {totalPages > 1 && (
            <div className="flex items-center justify-between px-4 py-3 border-t border-border/40">
              <span className="text-xs text-muted-foreground font-mono">
                {data?.total?.toLocaleString()} total · Page {page} of {totalPages}
              </span>
              <div className="flex gap-2">
                <button
                  onClick={() => setPage(p => Math.max(1, p - 1))}
                  disabled={page <= 1}
                  className="px-3 py-1.5 rounded-lg border border-border text-xs font-mono disabled:opacity-40 hover:border-primary/40 transition"
                >← Prev</button>
                <button
                  onClick={() => setPage(p => Math.min(totalPages, p + 1))}
                  disabled={page >= totalPages}
                  className="px-3 py-1.5 rounded-lg border border-border text-xs font-mono disabled:opacity-40 hover:border-primary/40 transition"
                >Next →</button>
              </div>
            </div>
          )}
        </div>

        {/* Nuclear Threat Feed */}
        {threatFeed?.items?.length ? (
          <div className="space-y-4">
            <div className="flex items-center gap-2">
              <Radio className="w-4 h-4 text-red-400 animate-pulse" />
              <h2 className="text-lg font-bold font-display text-foreground">Nuclear Sector ICS/OT Threat Feed</h2>
              <span className="text-[10px] font-mono text-muted-foreground">CISA ICS-CERT advisories</span>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {threatFeed.items.slice(0, 6).map((item: any) => (
                <a
                  key={item.id}
                  href={item.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="group block rounded-xl border border-border/50 bg-card/40 hover:border-primary/40 p-4 transition-all"
                >
                  <div className="flex items-start justify-between gap-2 mb-2">
                    <span className={`text-[10px] font-mono font-bold uppercase px-1.5 py-0.5 rounded border ${
                      item.severity === "critical" ? "text-red-400 bg-red-500/10 border-red-500/20" :
                      item.severity === "high" ? "text-orange-400 bg-orange-500/10 border-orange-500/20" :
                      "text-[#FFB800] bg-[#FFB800]/10 border-[#FFB800]/20"
                    }`}>{item.source} · {item.severity}</span>
                    <ExternalLink className="w-3 h-3 text-muted-foreground group-hover:text-primary transition-colors shrink-0" />
                  </div>
                  <p className="text-sm text-foreground font-semibold leading-snug line-clamp-2">{item.title}</p>
                  {item.published_at && (
                    <p className="text-[10px] text-muted-foreground font-mono mt-1.5">
                      {new Date(item.published_at).toLocaleDateString()}
                    </p>
                  )}
                </a>
              ))}
            </div>
          </div>
        ) : null}

        {/* POA&M Auto-Draft callout */}
        <div className="rounded-2xl border border-emerald-500/20 bg-emerald-500/5 px-6 py-5">
          <div className="flex items-start gap-3">
            <CheckCircle2 className="w-5 h-5 text-emerald-400 shrink-0 mt-0.5" />
            <div>
              <div className="font-semibold text-foreground mb-1">POA&amp;M Auto-Draft</div>
              <p className="text-sm text-muted-foreground leading-relaxed">
                Any KEV can be instantly drafted as a Plan of Action &amp; Milestones entry in your guardian-qs project.
                The draft includes the CVE description, all mapped controls, required action, and a
                <span className="text-primary"> unsigned content checksum</span>.
                It does not prove notification delivery, affected software or mitigation.
                Open a project → Cybersecurity tab to draft.
              </p>
            </div>
          </div>
        </div>

        {/* Scorecard + Attestation callout */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <a href="/score/demo" className="block rounded-2xl border border-primary/20 bg-primary/5 px-5 py-4 hover:border-primary/40 transition-all group">
            <FileText className="w-5 h-5 text-primary mb-2" />
            <div className="font-semibold text-foreground mb-1">Living Compliance Scorecard</div>
            <p className="text-xs text-muted-foreground leading-relaxed">
              Review an illustrative scorecard. Catalogue mappings and scores do not establish regulatory compliance or verified mitigation.
            </p>
            <div className="text-xs font-mono text-primary mt-3 group-hover:translate-x-0.5 transition-transform">
              Share posture →
            </div>
          </a>
          <a href="/attest/demo" className="block rounded-2xl border border-[#FFB800]/20 bg-[#FFB800]/5 px-5 py-4 hover:border-[#FFB800]/40 transition-all group">
            <Shield className="w-5 h-5 text-[#FFB800] mb-2" />
            <div className="font-semibold text-foreground mb-1">AI Governance Attestation Badge</div>
            <p className="text-xs text-muted-foreground leading-relaxed">
              Pass the FAM-PT AI escape simulation and receive a signed, embeddable attestation badge.
            </p>
            <div className="text-xs font-mono text-[#FFB800] mt-3 group-hover:translate-x-0.5 transition-transform">
              Get attested →
            </div>
          </a>
        </div>
      </div>
    </>
  );
}
