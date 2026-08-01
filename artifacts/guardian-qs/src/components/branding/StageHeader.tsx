import { useLocation, Link } from "wouter";
import { motion, useReducedMotion } from "framer-motion";
import { ShieldCheck, ChevronRight } from "lucide-react";

const SEGMENT_OVERRIDES: Record<string, string> = {
  calc: "Verified Calculators",
  projects: "Projects",
  "project-data-hub": "Project Data Hub",
  "knowledge-graph": "Knowledge Graph",
  "database-intelligence": "Database Intelligence",
  "reg-assist": "Regulatory Intelligence",
  "adams-search": "ADAMS Document Search",
  "nrc-compliance-review": "NRC Compliance Review",
  "psdar-builder": "PSDAR Builder",
  "ltp-builder": "LTP Builder",
  "funding-plan": "Funding Plan Report",
  "lt-checklist": "LT Readiness Checklist",
  "certifications-5082": "50.82 Certifications",
  "license-termination-report": "License Termination Report",
  "license-amendment-request": "License Amendment (LAR)",
  "psdar-annual-update": "PSDAR Annual Update",
  "occupational-dose": "Occupational Dose / ALARA",
  "recruiting-moderation": "Recruiting Moderation",
  "zeroclaw-compliance":   "SpiderClaw Compliance",
  "zeroclaw-platforms":    "SpiderClaw Platform Hub",
  "gp-rtos-ai":            "GP_RTOS AI Sovereignty Stack",
  "pcm4-stack":            "PCM⁴ Professional Cognitive Machine Stack",
  "bfs-partner-capstone":     "GP × BFS Partner Capstone Brief",
  "site-composer-preview":    "White-Label Brand Preview",
};

function titleize(slug: string): string {
  if (SEGMENT_OVERRIDES[slug]) return SEGMENT_OVERRIDES[slug];
  return slug
    .replace(/[-_]+/g, " ")
    .replace(/\b\w/g, (c) => c.toUpperCase())
    .replace(/\b(Of|The|And|For|To|In|On|A|An)\b/g, (c) => c.toLowerCase());
}

interface Crumb {
  label: string;
  href: string | null;
}

function buildCrumbs(path: string): Crumb[] {
  const segs = path.split("/").filter(Boolean);
  if (segs.length === 0) return [];

  const out: Crumb[] = [];
  let acc = "";
  segs.forEach((seg, i) => {
    acc += "/" + seg;
    const isLast = i === segs.length - 1;
    // Numeric ids → display as "#id" non-linked
    const label = /^\d+$/.test(seg) ? `#${seg}` : titleize(seg);
    out.push({ label, href: isLast ? null : acc });
  });
  return out;
}

/**
 * StageHeader — branded breadcrumb + page title that appears on interior
 * routes. Mirrors the PaywallGate hero typography (Cormorant Garamond)
 * and adds a subtle verified-AI badge on calc routes.
 */
export function StageHeader() {
  const [location] = useLocation();
  const reduce = useReducedMotion();

  // Hide on landing & routes that own a full-bleed hero / brand chrome
  const HIDE_EXACT = new Set([
    "/",
    "/blogs",
    "/community",
    "/settings",
    "/legal",
    "/intelligence",
    "/roles",
  ]);
  // Prefix matches for nested hero-owned trees
  const HIDE_PREFIX = ["/roles/"];
  if (HIDE_EXACT.has(location)) return null;
  if (HIDE_PREFIX.some((p) => location.startsWith(p))) return null;

  const crumbs = buildCrumbs(location);
  if (crumbs.length === 0) return null;

  const current = crumbs[crumbs.length - 1];
  const trail = crumbs.slice(0, -1);
  const isCalc = location.startsWith("/calc");

  return (
    <motion.header
      key={location}
      initial={reduce ? false : { opacity: 0, y: -8 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.35, ease: "easeOut" }}
      className="relative mb-6 md:mb-8 pb-5 border-b border-border/40"
    >
      {/* brand divider underline */}
      <span
        aria-hidden
        className="absolute -bottom-px left-0 h-[2px] w-32 md:w-48 rounded-full"
        style={{
          background:
            "linear-gradient(90deg, rgba(0,204,160,0.7) 0%, rgba(212,168,67,0.5) 60%, transparent 100%)",
        }}
      />

      <nav
        aria-label="Breadcrumb"
        className="flex items-center gap-1.5 text-[11px] uppercase tracking-[0.18em] text-muted-foreground/80 mb-2.5"
      >
        {trail.map((c, i) => (
          <span key={i} className="flex items-center gap-1.5">
            {c.href ? (
              <Link
                href={c.href}
                className="hover:text-foreground transition-colors"
              >
                {c.label}
              </Link>
            ) : (
              <span>{c.label}</span>
            )}
            <ChevronRight className="w-3 h-3 opacity-50" />
          </span>
        ))}
        <span className="text-foreground/90" aria-current="page">
          {current.label}
        </span>
      </nav>

      <div className="flex flex-wrap items-baseline gap-x-4 gap-y-2">
        <h1
          className="text-2xl md:text-[34px] leading-[1.1] tracking-tight"
          style={{
            fontFamily: "'Cormorant Garamond', serif",
            fontWeight: 600,
            color: "rgb(245, 245, 245)",
          }}
        >
          {current.label}
        </h1>

        {isCalc && (
          <motion.span
            initial={reduce ? false : { opacity: 0, scale: 0.95 }}
            animate={{ opacity: 1, scale: 1 }}
            transition={{ delay: 0.1, duration: 0.3 }}
            className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full border text-[10px] uppercase tracking-[0.16em]"
            style={{
              borderColor: "rgba(0,204,160,0.32)",
              background: "rgba(0,204,160,0.08)",
              color: "rgb(110, 231, 199)",
            }}
          >
            <ShieldCheck className="w-3 h-3" />
            NRC-Verified
          </motion.span>
        )}
      </div>
    </motion.header>
  );
}
