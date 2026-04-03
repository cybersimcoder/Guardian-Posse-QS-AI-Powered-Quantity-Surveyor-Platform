import { useQuery } from "@tanstack/react-query";
import { Mail, Building2, MessageSquare, Globe, Calendar, Download } from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";

const BASE_URL = import.meta.env.BASE_URL?.replace(/\/$/, "") ?? "";
const API_BASE = BASE_URL.replace("/guardian-qs", "/api-server");

type Lead = {
  id: number;
  email: string;
  name: string | null;
  company: string | null;
  message: string | null;
  source: string;
  createdAt: string;
};

const SOURCE_LABELS: Record<string, string> = {
  home: "Home Page",
  blog: "Blog",
  "dcgl-calculator": "DCGL Calculator",
  "wrs-calculator": "WRS Calculator",
  marssim: "MARSSIM Landing",
  website: "Website",
};

const SOURCE_COLORS: Record<string, string> = {
  home: "bg-primary/10 text-primary border-primary/20",
  blog: "bg-cyan-500/10 text-cyan-400 border-cyan-500/20",
  "dcgl-calculator": "bg-secondary/10 text-secondary border-secondary/20",
  "wrs-calculator": "bg-purple-500/10 text-purple-400 border-purple-500/20",
  marssim: "bg-orange-500/10 text-orange-400 border-orange-500/20",
  website: "bg-muted/40 text-muted-foreground border-border",
};

function exportCsv(leads: Lead[]) {
  const header = ["ID", "Email", "Name", "Company", "Source", "Message", "Submitted"];
  const rows = leads.map((l) => [
    l.id,
    l.email,
    l.name ?? "",
    l.company ?? "",
    l.source,
    (l.message ?? "").replace(/\n/g, " "),
    new Date(l.createdAt).toISOString(),
  ]);
  const csv = [header, ...rows].map((r) => r.map((v) => `"${String(v).replace(/"/g, '""')}"`).join(",")).join("\n");
  const blob = new Blob([csv], { type: "text/csv" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = `leads-${new Date().toISOString().slice(0, 10)}.csv`;
  a.click();
  URL.revokeObjectURL(url);
}

const ADMIN_KEY = "kojie-admin-2025";

export default function Leads() {
  const { data: leads = [], isLoading, isError } = useQuery<Lead[]>({
    queryKey: ["/api/leads"],
    queryFn: async () => {
      const res = await fetch(`${API_BASE}/api/leads`, {
        headers: { "x-admin-key": ADMIN_KEY },
      });
      if (!res.ok) throw new Error("Failed to fetch leads");
      return res.json();
    },
  });

  const sourceCounts = leads.reduce<Record<string, number>>((acc, l) => {
    acc[l.source] = (acc[l.source] ?? 0) + 1;
    return acc;
  }, {});

  return (
    <div className="p-6 md:p-10 space-y-8 max-w-6xl mx-auto">
      <div className="flex items-start justify-between gap-4 flex-wrap">
        <div>
          <h1 className="text-3xl font-display font-black text-foreground tracking-wide">
            Lead <span className="text-primary">Capture</span>
          </h1>
          <p className="text-muted-foreground mt-1 text-sm">
            Contacts who submitted their details via the Kojie.works public hub.
          </p>
        </div>
        {leads.length > 0 && (
          <button
            onClick={() => exportCsv(leads)}
            className="flex items-center gap-2 px-4 py-2 rounded-lg border border-border text-sm text-muted-foreground hover:text-foreground hover:border-primary/40 transition-colors"
          >
            <Download className="w-4 h-4" />
            Export CSV
          </button>
        )}
      </div>

      {/* Summary cards */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
        <Card>
          <CardContent className="pt-5 pb-4">
            <p className="text-xs font-mono text-muted-foreground uppercase tracking-wider mb-1">Total Leads</p>
            <p className="text-3xl font-display font-black text-foreground">{leads.length}</p>
          </CardContent>
        </Card>
        {Object.entries(sourceCounts).slice(0, 3).map(([src, count]) => (
          <Card key={src}>
            <CardContent className="pt-5 pb-4">
              <p className="text-xs font-mono text-muted-foreground uppercase tracking-wider mb-1">
                {SOURCE_LABELS[src] ?? src}
              </p>
              <p className="text-3xl font-display font-black text-primary">{count}</p>
            </CardContent>
          </Card>
        ))}
      </div>

      {/* Leads table */}
      <Card>
        <CardHeader className="pb-2">
          <CardTitle className="text-base font-display font-bold text-foreground">All Leads</CardTitle>
        </CardHeader>
        <CardContent>
          {isLoading && (
            <div className="py-12 text-center text-muted-foreground text-sm animate-pulse">Loading leads…</div>
          )}
          {isError && (
            <div className="py-12 text-center text-red-400 text-sm">Failed to load leads. Check API server.</div>
          )}
          {!isLoading && !isError && leads.length === 0 && (
            <div className="py-16 text-center space-y-3">
              <Mail className="w-10 h-10 text-muted-foreground/30 mx-auto" />
              <p className="text-muted-foreground text-sm">No leads yet.</p>
              <p className="text-xs text-muted-foreground/60">
                The email capture form on Kojie.works will populate this list.
              </p>
            </div>
          )}
          {leads.length > 0 && (
            <div className="overflow-x-auto -mx-6">
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b border-border">
                    {["Contact", "Organisation", "Source", "Message", "Date"].map((h) => (
                      <th key={h} className="px-6 py-3 text-left text-xs font-mono text-muted-foreground uppercase tracking-wider">
                        {h}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody className="divide-y divide-border/50">
                  {leads.map((lead) => (
                    <tr key={lead.id} className="hover:bg-white/2 transition-colors">
                      <td className="px-6 py-4">
                        <div className="font-medium text-foreground">{lead.name ?? <span className="text-muted-foreground italic">—</span>}</div>
                        <div className="flex items-center gap-1.5 mt-0.5">
                          <Mail className="w-3 h-3 text-muted-foreground" />
                          <a href={`mailto:${lead.email}`} className="text-primary hover:underline text-xs">{lead.email}</a>
                        </div>
                      </td>
                      <td className="px-6 py-4">
                        {lead.company ? (
                          <div className="flex items-center gap-1.5 text-muted-foreground">
                            <Building2 className="w-3 h-3 shrink-0" />
                            <span className="text-xs">{lead.company}</span>
                          </div>
                        ) : (
                          <span className="text-muted-foreground/40 text-xs italic">—</span>
                        )}
                      </td>
                      <td className="px-6 py-4">
                        <span className={`inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full text-xs font-mono border ${SOURCE_COLORS[lead.source] ?? SOURCE_COLORS.website}`}>
                          <Globe className="w-2.5 h-2.5" />
                          {SOURCE_LABELS[lead.source] ?? lead.source}
                        </span>
                      </td>
                      <td className="px-6 py-4 max-w-xs">
                        {lead.message ? (
                          <div className="flex items-start gap-1.5 text-muted-foreground">
                            <MessageSquare className="w-3 h-3 mt-0.5 shrink-0" />
                            <span className="text-xs line-clamp-2">{lead.message}</span>
                          </div>
                        ) : (
                          <span className="text-muted-foreground/40 text-xs italic">—</span>
                        )}
                      </td>
                      <td className="px-6 py-4">
                        <div className="flex items-center gap-1.5 text-muted-foreground">
                          <Calendar className="w-3 h-3" />
                          <span className="text-xs tabular-nums">
                            {new Date(lead.createdAt).toLocaleDateString("en-US", {
                              month: "short",
                              day: "numeric",
                              year: "numeric",
                            })}
                          </span>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
