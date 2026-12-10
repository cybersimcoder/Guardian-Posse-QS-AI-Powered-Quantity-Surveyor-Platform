/**
 * Featured Partner — Brown Federal Services (read-only, public).
 *
 * Surfaces the same BFS featured-employer card that runs on Kojie Talent
 * Scout, here on Kojie Tools. It fetches the public featured endpoint
 * (GET /api/recruiting/partner-bfs/featured) and renders the brand block
 * plus any operator-curated open roles with direct apply links.
 *
 * No admin controls here — curation stays on Talent Scout. If the endpoint
 * is unreachable or returns no partner, the component renders nothing so the
 * Home layout degrades gracefully.
 */

import { useEffect, useState } from "react";
import { Briefcase, ExternalLink } from "lucide-react";

const BASE = ((import.meta as any).env?.BASE_URL ?? "").replace(/\/$/, "");
const API_BASE = import.meta.env.PROD ? "" : BASE.replace("/kojie-tools", "/api-server");

type BfsJob = {
  id: number;
  externalId: string;
  title: string;
  department: string | null;
  location: string | null;
  workType: string | null;
  applyUrl: string;
};
type BfsPartner = {
  source: string;
  boardToken: string;
  companyName: string;
  website: string;
  careersUrl: string;
  tagline: string;
  description: string;
};

export default function FeaturedPartnerBFS() {
  const [partner, setPartner] = useState<BfsPartner | null>(null);
  const [jobs, setJobs] = useState<BfsJob[]>([]);

  useEffect(() => {
    let alive = true;
    (async () => {
      try {
        const r = await fetch(`${API_BASE}/api/recruiting/partner-bfs/featured`);
        if (!r.ok) return;
        const d = await r.json();
        if (!alive) return;
        setPartner(d.partner ?? null);
        setJobs(Array.isArray(d.jobs) ? d.jobs : []);
      } catch {
        /* render nothing on failure — Home layout still works */
      }
    })();
    return () => { alive = false; };
  }, []);

  if (!partner) return null;

  return (
    <div className="mt-4 max-w-5xl mx-auto text-left">
      <div className="rounded-2xl border border-cyan-500/30 bg-gradient-to-br from-cyan-950/40 via-background to-background p-6">
        {/* Header row */}
        <div className="flex flex-wrap items-start gap-4 mb-4">
          <div className="p-2.5 rounded-xl bg-cyan-500/10 border border-cyan-500/20 text-cyan-400 shrink-0">
            <Briefcase className="w-5 h-5" />
          </div>
          <div className="flex-1 min-w-0">
            <div className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full border border-cyan-500/30 bg-cyan-500/8 text-[10px] font-mono uppercase tracking-widest text-cyan-400 mb-1.5">
              ★ Featured Partner · AI Services · Federal Deployment
            </div>
            <h3 className="text-lg font-bold leading-tight">
              <span className="text-cyan-400">BFS AI Services</span>
              <span className="text-muted-foreground text-sm font-normal ml-2">— Brown Federal Services</span>
            </h3>
            <p className="text-sm text-muted-foreground mt-0.5">{partner.tagline}</p>
          </div>
          <div className="shrink-0 flex flex-col items-end gap-1.5">
            <a
              href={partner.careersUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-cyan-500/15 border border-cyan-500/30 text-cyan-300 text-xs font-semibold hover:bg-cyan-500/25 transition-colors"
            >
              View openings <ExternalLink className="w-3 h-3" />
            </a>
            <a
              href={partner.website}
              target="_blank"
              rel="noopener noreferrer"
              className="text-[11px] text-muted-foreground hover:text-cyan-400 inline-flex items-center gap-1 transition-colors"
            >
              brownfederalservices.com <ExternalLink className="w-2.5 h-2.5" />
            </a>
          </div>
        </div>

        <p className="text-sm text-muted-foreground leading-relaxed mb-4">{partner.description}</p>

        {jobs.length > 0 && (
          <div className="grid gap-1.5 mb-4">
            {jobs.map((j) => (
              <div
                key={j.id}
                className="flex items-center gap-2 rounded-lg bg-background/50 border border-cyan-500/12 px-3 py-2.5"
              >
                <span className="shrink-0 px-1.5 py-0.5 rounded text-[9.5px] font-mono tracking-widest bg-cyan-500/12 text-cyan-400 border border-cyan-500/30">
                  BFS
                </span>
                <div className="flex-1 min-w-0">
                  <div className="text-sm font-medium truncate">{j.title}</div>
                  <div className="text-[11px] text-muted-foreground truncate">
                    {[j.department, j.location, j.workType].filter(Boolean).join(" · ") || "Open role"}
                  </div>
                </div>
                <a
                  href={j.applyUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="shrink-0 text-[11.5px] text-cyan-400 hover:underline inline-flex items-center gap-1"
                >
                  Apply <ExternalLink className="w-3 h-3" />
                </a>
              </div>
            ))}
          </div>
        )}

        <div className="flex items-center justify-between flex-wrap gap-2">
          <p className="text-[10px] font-mono uppercase tracking-wider text-cyan-500/50">
            DOE · NRC · CMMC · FEDERAL CIVILIAN · NUCLEAR D&amp;D · ENVIRONMENTAL REMEDIATION
          </p>
          <a
            href="https://brownfederalservices.com"
            target="_blank" rel="noreferrer"
            className="text-[11px] text-cyan-400/70 hover:text-cyan-300 font-mono inline-flex items-center gap-1 transition-colors"
          >
            bfs ai services → <ExternalLink className="w-2.5 h-2.5" />
          </a>
        </div>
      </div>
    </div>
  );
}
