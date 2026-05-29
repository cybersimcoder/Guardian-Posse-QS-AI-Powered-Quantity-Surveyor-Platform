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
      <div className="rounded-2xl border-2 border-amber-500/40 bg-gradient-to-br from-amber-500/10 via-transparent to-transparent p-5">
        <div className="flex items-start gap-3 mb-3">
          <div className="p-2.5 rounded-xl bg-amber-500/15 text-amber-300 shrink-0">
            <Briefcase className="w-5 h-5" />
          </div>
          <div className="flex-1 min-w-0">
            <div className="text-[10px] font-mono uppercase tracking-widest text-amber-400/80 mb-0.5">
              ★ Featured partner employer · Hiring now
            </div>
            <h3 className="text-base font-bold text-amber-200">{partner.companyName}</h3>
            <p className="text-sm text-foreground/80 mt-0.5">{partner.tagline}</p>
          </div>
          <div className="shrink-0 flex flex-col items-end gap-1.5">
            <a
              href={partner.careersUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-amber-500 text-background text-xs font-medium hover:bg-amber-400 transition-colors"
            >
              View all openings <ExternalLink className="w-3 h-3" />
            </a>
            <a
              href={partner.website}
              target="_blank"
              rel="noopener noreferrer"
              className="text-[11px] text-muted-foreground hover:text-foreground inline-flex items-center gap-1"
            >
              brownfederalservices.com <ExternalLink className="w-2.5 h-2.5" />
            </a>
          </div>
        </div>

        <p className="text-sm text-muted-foreground leading-relaxed mb-3">{partner.description}</p>

        {jobs.length > 0 && (
          <div className="grid gap-1.5">
            {jobs.map((j) => (
              <div
                key={j.id}
                className="flex items-center gap-2 rounded-md bg-card/60 border border-border px-3 py-2"
              >
                <span className="shrink-0 px-1.5 py-0.5 rounded text-[9.5px] font-mono tracking-widest bg-amber-500/15 text-amber-300 border border-amber-500/40">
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
                  className="shrink-0 text-[11.5px] text-primary hover:underline inline-flex items-center gap-1"
                >
                  Apply <ExternalLink className="w-3 h-3" />
                </a>
              </div>
            ))}
          </div>
        )}

        <p className="text-[10px] font-mono uppercase tracking-wider text-muted-foreground/70 mt-3">
          DOE · DoD · FEDERAL CIVILIAN · NUCLEAR OPS · ENVIRONMENTAL REMEDIATION
        </p>
      </div>
    </div>
  );
}
