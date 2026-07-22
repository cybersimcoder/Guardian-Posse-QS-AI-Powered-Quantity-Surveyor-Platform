import { useEffect, useState } from "react";
import { motion, useReducedMotion } from "framer-motion";
import { Link, useLocation } from "wouter";
import {
  Briefcase, Search, RefreshCw, Plus, ExternalLink, ArrowRight, Shield,
  Sparkles, Upload, FileText, Loader2, CheckCircle2, Layers, Wand2,
  Inbox, ChevronDown, ChevronRight, Mail, AlertCircle,
  Bookmark, BookmarkCheck, Send, Trash2, ClipboardList, User2, Clock,
  TrendingUp, XCircle, CircleDot,
} from "lucide-react";
import SiteMeta from "@/components/SiteMeta";
import { KojieLogo } from "@/components/Logo";
import { RecruitingNav } from "@/components/RecruitingNav";
import { useSession } from "@/lib/auth";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Tabs, TabsList, TabsTrigger, TabsContent } from "@/components/ui/tabs";
import {
  Select, SelectContent, SelectItem, SelectTrigger, SelectValue,
} from "@/components/ui/select";
import {
  Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription, DialogFooter,
} from "@/components/ui/dialog";
import { API_BASE, recruitingHeaders as apiHeaders } from "@/lib/recruitingApi";
import { authHeaders } from "@/lib/auth";
import {
  guessDomainFromJob, FINDER_PREFILL_KEY,
  type LeadFinderPrefill,
} from "@/lib/jobsShared";
import {
  parsePostingFromText, parsePostingFromFile, listScoutsForPosting,
  cloneAndRevisePosting,
  getMyResume, uploadMyResume, applyMyResumeToOwnJob,
  listReceivedApplications,
  listSavedJobs, saveJob, unsaveJob, emailSavedJob,
  type PostingProposal, type ClonedPostingProposal, type ScoutForPosting, type UserResume,
  type ReceivedApplication, type SavedAggJob,
} from "@/lib/api";
import { DISCIPLINES, findDiscipline, type DisciplineId } from "@/ontology";
import { SdvosbBadge } from "@/components/SdvosbBadge";

// ─────────────────────────────────────────────────────────────────────────────
//  Public Job Board (Greenhouse / Lever / Workable / SmartRecruiters / Ashby
//  + recruiter-published roles).  Styled to match the rest of the Talent
//  Scout app — fixed glass header, font-display headings with the gold
//  italic accent, shadcn Card/Tabs/Select primitives.  Data plumbing
//  (aggregate fetch, prefill bridge to Lead Finder, posting submit) is
//  unchanged from the legacy inline-styled version.
// ─────────────────────────────────────────────────────────────────────────────

type SubTab = "board" | "postings" | "leads" | "saved" | "applications";
const TABS: SubTab[] = ["board", "postings", "leads", "saved", "applications"];

function readTabFromUrl(): SubTab {
  if (typeof window === "undefined") return "board";
  const t = new URLSearchParams(window.location.search).get("tab") as SubTab | null;
  return t && TABS.includes(t) ? t : "board";
}

// `?discipline=<id>` facet filter — the six ids match the sitemap entries
// and the ontology DISCIPLINES list. We read it from the URL (no Select
// chrome — these are landing-page URLs surfaced in the sitemap/llms.txt
// for SEO, cleared via the in-board "clear" chip).
const DISCIPLINE_IDS = new Set<string>(DISCIPLINES.map((d) => d.id));
function readDisciplineFromUrl(): DisciplineId | null {
  if (typeof window === "undefined") return null;
  const d = new URLSearchParams(window.location.search).get("discipline");
  return d && DISCIPLINE_IDS.has(d) ? (d as DisciplineId) : null;
}

// Curated per-discipline regex used to filter aggregated postings on the
// board. Kept local to Jobs.tsx (not in /ontology) because matching
// heuristics are a UI concern — the ontology owns identity, this owns
// recall. Patterns target distinctive titles + acronyms; we deliberately
// avoid noisy tokens like "engineer" or "jobs".
const DISCIPLINE_MATCHERS: Record<DisciplineId, RegExp> = {
  "nuclear-dd": /\b(decommission|decommissioning|d\s*&\s*d|d&d|marssim|dcgl|final\s*status\s*survey|fss|radcon|deactivat\w*|hanford|savannah\s*river|oak\s*ridge|los\s*alamos|legacy\s*management|em\s*contract)\b/i,
  "reactor-engineering": /\b(reactor\s+(engineer|engineering|design)|core\s+design|neutronics|thermal[-\s]?hydraulics?|pwr|bwr|smr|small\s+modular\s+reactor|fuel\s+(engineer|cycle)|10\s*cfr\s*50|nuclear\s+(licensing|fuel))\b/i,
  "instrumentation-controls": /\b(i\s*&\s*c|i&c|instrumentation(\s+(and|&)\s+controls?)?|controls?\s+engineer|dcs|plc|sis|safety\s+instrumented|isa[-\s]?84|distributed\s+control\s+system|programmable\s+logic)\b/i,
  "radiation-protection": /\b(health\s+physic\w*|radiation\s+protection|radcon|rad\s+con|dosimetry|alara|10\s*cfr\s*20|10\s*cfr\s*835|doe[-\s]?std[-\s]?1098|rp\s+technician|radiological\s+(control|engineer))\b/i,
  "ics-cybersecurity": /\b(ics\s+(cyber|security)|ot\s+(cyber|security)|operational\s+technology|10\s*cfr\s*73\.54|iec\s*62443|critical\s+infrastructure\s+(cyber|security)|purdue\s+model|scada\s+security|industrial\s+control\s+system\s+(cyber|security))\b/i,
  "project-controls": /\b(project\s+controls?|scheduler|primavera\s*p6|\bp6\b|earned\s+value|evm|cost\s+(engineer|estimator)|aacei?|pmo\s+(analyst|lead)|planner\s*\/?\s*scheduler)\b/i,
  // Distinctive RTOS / embedded tokens — product names, safety standards, and
  // tactical-data-link acronyms. Avoids noisy bare words like "embedded" or
  // "real-time" on their own.
  "embedded-rtos": /\b(rtos|vxworks|qnx|neutrino|lynx\s*os|integrity[-\s]?178|green\s*hills\s+integrity|threadx|zephyr|freertos|nuttx|rtems|do[-\s]?178[abc]?|arinc[-\s]?653|link[-\s]?16|tactical\s+data\s+link|tadil|separation\s+kernel|bare[-\s]?metal|firmware\s+(engineer|developer)|embedded\s+(real[-\s]?time|firmware))\b/i,
  // Satellite / spacecraft / ground-segment tokens. Targets distinctive
  // mission-system vocabulary (TT&C, GNC, link budget, smallsat, orbital
  // mechanics) so that a "satellite software engineer" posting surfaces here
  // and not under embedded-rtos or ics-cybersecurity.
  "satellite-leo": /\b(satellite\s+(engineer|software|systems?|operations?|payload)|ground\s+(segment|station|control)\s+(engineer|software|ops)|spacecraft\s+(engineer|gn&c|gnc|software|systems?)|tt&c|telemetry\s*(,?\s*tracking|command)|link\s+budget|orbital\s+mechanics?|smallsat|cubesat|nanosatellite|microsatellite|leo\s+(satellite|mission|orbit)|geostationary\s+(engineer|orbit|satellite)|starshield|onboard\s+(computer|processor|fpga)|mission\s+operations\s+(engineer|center)|flight\s+(dynamics|software)\s+(engineer|lead)|launch\s+vehicle\s+(systems?|software|engineer)|constellation\s+(design|operations?|engineer))\b/i,
};

// ── Compensation display ────────────────────────────────────────────────────
// The aggregated endpoint surfaces salaryMin/salaryMax/salaryCurrency/
// salaryPeriod when the upstream board exposed them (Adzuna + USAJOBS
// today). Render a compact chip; absence is shown as a muted "—" only
// when the sort/filter context calls for it.
function formatSalary(j: any): string | null {
  const min = typeof j.salaryMin === "number" ? j.salaryMin : null;
  const max = typeof j.salaryMax === "number" ? j.salaryMax : null;
  if (!min && !max) return null;
  // Currency symbol map for the common Adzuna territories; falls through
  // to "ISO " prefix (e.g. "PLN 80k") for anything we don't have a glyph
  // for. Never hardcoded to "$" — a £45k UK salary mislabeled as $45k is
  // the kind of small lie that costs trust.
  const CCY_SYMBOL: Record<string, string> = {
    USD: "$", CAD: "$", AUD: "$", NZD: "$",
    GBP: "£", EUR: "€", JPY: "¥", CHF: "CHF ", INR: "₹",
  };
  const code = String(j.salaryCurrency ?? "USD").toUpperCase();
  const cur = CCY_SYMBOL[code] ?? `${code} `;
  const per = j.salaryPeriod === "hour" ? "/hr" : j.salaryPeriod === "year" ? "/yr" : "";
  const fmt = (n: number) =>
    n >= 1000 ? `${cur}${Math.round(n / 1000)}k` : `${cur}${Math.round(n)}`;
  if (min && max && min !== max) return `${fmt(min)}–${fmt(max)}${per}`;
  return `${fmt(min ?? max!)}${per}`;
}
// For sort: a single numeric proxy. Prefer max, fall back to min, then 0.
// Hourly rates are scaled to annualized (2080 hr/yr) so they don't get
// buried at the bottom of a "highest pay" sort vs salaried roles.
function salaryRankValue(j: any): number {
  const min = typeof j.salaryMin === "number" ? j.salaryMin : 0;
  const max = typeof j.salaryMax === "number" ? j.salaryMax : 0;
  const base = max || min || 0;
  return j.salaryPeriod === "hour" ? base * 2080 : base;
}

// ── Candidate W-score (Gilbert worthy-performance applied per-card) ─────────
// Given the visitor's parsed resume (skills + title), score each aggregated
// job by token overlap:
//
//   A = Σ matched signal-token weights (resume ∩ job), with job-title
//       hits weighted 3× a description-only hit (title carries the most
//       role-identity signal)
//   B = max(8, |job signal tokens| + 2·|job title tokens|)
//       — the "behavior cost" proxy: how much signal the role demands.
//       Floor of 8 prevents a one-line listing from gaming W → 1.
//   W = min(1, A / B) ∈ [0, 1]
//
// Then percentile-rank W across the currently filtered set so the chip
// reads "W = 0.34 · top 12%" — a number anyone can sort by, plus a
// social-comparison cue that's actually grounded in the visible board.
const W_STOPWORDS = new Set([
  "the","and","for","with","you","our","are","not","will","have","has","this","that","from","into","your",
  "but","all","can","may","any","one","two","new","use","via","per","via","etc","inc","llc","ltd","est",
]);
function tokenizeForScore(s: string | null | undefined): string[] {
  return String(s ?? "")
    .toLowerCase()
    .split(/[^a-z0-9+#./-]+/)
    .filter((t) => t.length >= 3 && !W_STOPWORDS.has(t));
}
interface ResumeForScoring {
  skills?: string[] | null;
  currentTitle?: string | null;
  summary?: string | null;
}
function computeWForJob(
  parsed: ResumeForScoring | null,
  job: any,
): { W: number; A: number; B: number; matched: string[] } | null {
  if (!parsed) return null;
  const resumeTokens = new Set<string>();
  for (const s of parsed.skills ?? []) tokenizeForScore(s).forEach((t) => resumeTokens.add(t));
  tokenizeForScore(parsed.currentTitle).forEach((t) => resumeTokens.add(t));
  if (resumeTokens.size === 0) return null;

  const titleTokens = new Set(tokenizeForScore(job.title));
  const descTokens = new Set(tokenizeForScore(String(job.description ?? "").slice(0, 3000)));
  const jobTokens = new Set<string>([...titleTokens, ...descTokens]);
  if (jobTokens.size === 0) return null;

  let A = 0;
  const matched: string[] = [];
  for (const t of resumeTokens) {
    if (titleTokens.has(t)) {
      A += 3;
      matched.push(t);
    } else if (descTokens.has(t)) {
      A += 1;
      matched.push(t);
    }
  }
  const B = Math.max(8, jobTokens.size + titleTokens.size * 2);
  const W = Math.min(1, A / B);
  return { W, A, B, matched: matched.slice(0, 8) };
}

function matchesDiscipline(job: any, id: DisciplineId): boolean {
  const hay = `${job?.title ?? ""} ${job?.department ?? ""} ${job?.companyName ?? ""} ${job?.description ?? ""}`;
  return DISCIPLINE_MATCHERS[id].test(hay);
}

// ── Clearance facet ────────────────────────────────────────────────────────
// Buyer-language chips for the cleared/nuclear staffing demo path. Same
// pattern as DISCIPLINE_MATCHERS: regex over the posting text, applied as a
// facet that composes with everything else. Inferred (not structured) because
// upstream board APIs don't expose a clearance field — we match on the
// wording recruiters actually use.
type ClearanceId = "public-trust" | "secret" | "ts" | "ts-sci" | "doe-q";

const CLEARANCE_OPTIONS: { id: ClearanceId; chip: string; full: string }[] = [
  { id: "public-trust", chip: "Public Trust", full: "Public Trust / HSPD-12" },
  { id: "secret",       chip: "Secret",       full: "Active Secret clearance" },
  { id: "ts",           chip: "TS",           full: "Top Secret clearance" },
  { id: "ts-sci",       chip: "TS/SCI",       full: "TS/SCI eligibility" },
  { id: "doe-q",        chip: "DOE-Q",        full: "DOE Q clearance (10 CFR 710)" },
];

const CLEARANCE_MATCHERS: Record<ClearanceId, RegExp> = {
  "public-trust": /\b(public[-\s]?trust|hspd[-\s]?12|moderate[-\s]?risk\s+public)\b/i,
  // Match "secret" but NOT "top secret" / "ts/sci". Enforced at match-time
  // by stripping TS phrasing from the haystack before testing (see
  // matchesClearance). The pattern itself stays simple.
  "secret":       /\b(active\s+)?secret\s+(clearance|eligible|eligibility|required)\b|\bdod\s+secret\b|\bsecret[-\s]?level\s+clearance\b/i,
  "ts":           /\btop[-\s]?secret\s+(clearance|eligibility|required|eligible)\b|\b(active\s+)?ts\s+(clearance|eligible|eligibility|required)\b/i,
  "ts-sci":       /\bts\s*\/\s*sci\b|\btop[-\s]?secret\s*\/\s*sci\b|\bsci\s+(eligibility|eligible|clearance|required)\b|\bts\s+sci\b/i,
  "doe-q":        /\bdoe[-\s]?q\s+(clearance|eligible)\b|\bq\s+clearance\b|\b10\s*cfr\s*710\b|\bdoe\s+q\b/i,
};

function matchesClearance(job: any, id: ClearanceId): boolean {
  const raw = `${job?.title ?? ""} ${job?.department ?? ""} ${job?.description ?? ""} ${job?.requirements ?? ""}`;
  // For the Secret chip, strip TS / TS-SCI phrasing first so "top secret
  // clearance" does NOT contaminate Secret results. (TS roles often mention
  // "secret clearance" in passing as a baseline requirement.)
  const hay = id === "secret"
    ? raw.replace(/\btop[-\s]?secret\b/gi, "").replace(/\bts\s*\/\s*sci\b/gi, "").replace(/\bts\s+sci\b/gi, "")
    : raw;
  return CLEARANCE_MATCHERS[id].test(hay);
}

// ── Scroll-reveal preset — mirrors Home.tsx exactly. ────────────────────────
const reveal = {
  initial: { opacity: 0, y: 28 },
  whileInView: { opacity: 1, y: 0 },
  viewport: { once: true, margin: "-80px" },
  transition: { duration: 0.6, ease: "easeOut" },
} as const;

// ── Ambient background — same animated grid + orbs as the landing page. ─────
function AmbientBackground() {
  const reduce = useReducedMotion();
  return (
    <div className="pointer-events-none fixed inset-0 overflow-hidden -z-0" aria-hidden>
      <div
        className="absolute inset-0 opacity-[0.07]"
        style={{
          backgroundImage:
            "linear-gradient(rgba(0,229,255,.5) 1px, transparent 1px), linear-gradient(90deg, rgba(0,229,255,.5) 1px, transparent 1px)",
          backgroundSize: "56px 56px",
          maskImage: "radial-gradient(ellipse at 50% 35%, black 30%, transparent 75%)",
        }}
      />
      <motion.div
        className="absolute -top-40 -left-40 w-[440px] h-[440px] rounded-full bg-primary/10 blur-[150px]"
        animate={reduce ? undefined : { x: [0, 80, 0], y: [0, 40, 0] }}
        transition={{ duration: 22, repeat: Infinity, ease: "easeInOut" }}
      />
      <motion.div
        className="absolute top-1/4 right-[-160px] w-[560px] h-[560px] rounded-full bg-gold/15 blur-[140px]"
        animate={reduce ? undefined : { x: [0, -60, 0], y: [0, 70, 0] }}
        transition={{ duration: 26, repeat: Infinity, ease: "easeInOut" }}
      />
      <motion.div
        className="absolute bottom-[-200px] left-1/3 w-[520px] h-[520px] rounded-full bg-violet/15 blur-[140px]"
        animate={reduce ? undefined : { x: [0, 40, 0], y: [0, -40, 0] }}
        transition={{ duration: 30, repeat: Infinity, ease: "easeInOut" }}
      />
    </div>
  );
}

// ── BPM pulse — 144 BPM = 416 ms per beat, matches the landing page. ────────
function BpmPulse() {
  const reduce = useReducedMotion();
  return (
    <div className="flex items-center gap-2 text-[10px] font-mono uppercase tracking-[0.2em] text-primary/90">
      <motion.span
        className="inline-block w-2 h-2 rounded-full bg-primary"
        animate={reduce ? undefined : { opacity: [1, 0.25, 1], scale: [1, 0.7, 1] }}
        transition={reduce ? undefined : { duration: 0.416, repeat: Infinity, ease: "easeInOut" }}
      />
      <span>144 BPM · truth algorithm</span>
    </div>
  );
}

export default function Jobs() {
  const [, setLocation] = useLocation();
  const session = useSession();
  const [tab, setTabState] = useState<SubTab>(readTabFromUrl);
  const [discipline, setDisciplineState] = useState<DisciplineId | null>(readDisciplineFromUrl);
  const [status, setStatus] = useState<{
    hunter?: { configured: boolean };
  }>({});
  const activeDiscipline = discipline ? findDiscipline(discipline) : undefined;

  const clearDiscipline = () => {
    setDisciplineState(null);
    try {
      const url = new URL(window.location.href);
      url.searchParams.delete("discipline");
      window.history.replaceState({}, "", url.toString());
    } catch {}
  };

  // Find-people bridge: stash a prefill in sessionStorage, then route to
  // /app/finder.  Protected encodes the requested path as ?next= and
  // Auth.tsx restores it after OTP verification so the user lands back on
  // Finder with the prefill banner intact (sessionStorage survives the
  // round-trip because we never leave the origin).
  const sendToLeadFinder = (job: any) => {
    const payload: LeadFinderPrefill = {
      companyName: String(job?.companyName || job?.boardToken || "").trim() || "this company",
      domainHint: guessDomainFromJob(job),
      source: String(job?.source || job?._kind || "job-board"),
      jobTitle: job?.title ? String(job.title) : undefined,
      ts: Date.now(),
    };
    try { sessionStorage.setItem(FINDER_PREFILL_KEY, JSON.stringify(payload)); } catch {}
    setLocation("/app/finder");
  };

  const setTab = (t: SubTab) => {
    setTabState(t);
    try {
      const url = new URL(window.location.href);
      if (t === "board") url.searchParams.delete("tab"); else url.searchParams.set("tab", t);
      window.history.replaceState({}, "", url.toString());
    } catch {}
  };

  useEffect(() => {
    const onPop = () => {
      setTabState(readTabFromUrl());
      setDisciplineState(readDisciplineFromUrl());
    };
    window.addEventListener("popstate", onPop);
    return () => window.removeEventListener("popstate", onPop);
  }, []);

  useEffect(() => {
    fetch(`${API_BASE}/api/recruiting/integrations/status`)
      .then((r) => r.json())
      .then(setStatus)
      .catch(() => {});
  }, []);

  return (
    <div className="min-h-screen bg-background flex flex-col">
      <SiteMeta
        title={activeDiscipline
          ? `${activeDiscipline.label} Jobs — Kojie Talent Scout · Aggregated from Greenhouse, Lever, Workable, Ashby, Workday, BambooHR, USAJOBS`
          : "Job Board — Kojie Talent Scout · Greenhouse, Lever, Workable, SmartRecruiters, Ashby, Workday, BambooHR"}
        description={activeDiscipline
          ? `${activeDiscipline.label} job postings aggregated from public boards (Greenhouse, Lever, Workable, SmartRecruiters, Ashby, Workday, BambooHR, USAJOBS, Google Jobs, Jooble, Adzuna). ${activeDiscipline.blurb} Free to browse and apply. Click 'Find people' on any role to surface candidates in the Lead Finder (sign-in required to protect Hunter enrichment credits).`
          : "Aggregated public job postings from Greenhouse, Lever, Workable, SmartRecruiters, Ashby, Workday, and BambooHR — plus recruiter postings. Free to browse and apply. Click 'Find people' on any role to surface candidates in the Lead Finder (sign-in required to protect Hunter enrichment credits)."}
        path={activeDiscipline ? `/jobs?discipline=${activeDiscipline.id}` : "/jobs"}
        keywords={activeDiscipline
          ? `${activeDiscipline.keywords.join(", ")}, aggregated job board, Greenhouse jobs API, Lever jobs API, Ashby jobs, Workday jobs, USAJOBS, ${activeDiscipline.label} recruiter`
          : "aggregated job board, Greenhouse jobs API, Lever jobs API, Workable jobs API, SmartRecruiters jobs, Ashby jobs, Workday jobs, BambooHR jobs, nuclear engineering jobs, MARSSIM jobs, ICS cybersecurity jobs, recruiter posting platform"}
        jsonLd={[
          {
            "@context": "https://schema.org",
            "@type": "BreadcrumbList",
            itemListElement: [
              { "@type": "ListItem", position: 1, name: "Kojie.works", item: "https://kojie.works/" },
              { "@type": "ListItem", position: 2, name: "Talent Scout", item: "https://kojie.works/talent-scout/" },
              { "@type": "ListItem", position: 3, name: "Jobs", item: "https://kojie.works/talent-scout/jobs" },
              ...(activeDiscipline
                ? [{ "@type": "ListItem", position: 4, name: `${activeDiscipline.label} Jobs`, item: `https://kojie.works/talent-scout/jobs?discipline=${activeDiscipline.id}` }]
                : []),
            ],
          },
          {
            "@context": "https://schema.org",
            "@type": "CollectionPage",
            name: activeDiscipline ? `${activeDiscipline.label} — Aggregated Job Board` : "Aggregated Engineering & Recruiting Job Board",
            url: activeDiscipline ? `https://kojie.works/talent-scout/jobs?discipline=${activeDiscipline.id}` : "https://kojie.works/talent-scout/jobs",
            description: activeDiscipline
              ? `${activeDiscipline.label} postings aggregated from public board APIs. ${activeDiscipline.blurb}`
              : "Live aggregated postings from Greenhouse, Lever, Workable, SmartRecruiters, Ashby, Workday, and BambooHR plus recruiter-published roles.",
            ...(activeDiscipline ? { about: { "@type": "DefinedTerm", name: activeDiscipline.label, description: activeDiscipline.blurb, termCode: activeDiscipline.occupationalCategory } } : {}),
            isPartOf: { "@id": "https://kojie.works/talent-scout/#website" },
          },
        ]}
      />

      {/* Public nav — mirrors Home so the brand feels identical end-to-end.
          When signed in, swap the Sign in / Get Started pair for a single
          "Open app" CTA that honors the persisted session in localStorage. */}
      <header className="fixed top-0 left-0 right-0 z-50 glass-panel border-b border-border">
        <div className="max-w-7xl mx-auto px-6 h-16 flex items-center justify-between">
          <Link href="/"><KojieLogo size="md" /></Link>
          <div className="flex items-center gap-4">
            {/* Bundle link — same signpost as Home so the cross-sell page is
                one click from the board. Hidden on narrow screens to keep
                the signed-in row from wrapping. */}
            <Link
              href="/compliance-and-cleared-hiring"
              className="hidden md:inline-flex items-center gap-1.5 text-[10px] font-mono uppercase tracking-[0.18em] text-gold/85 hover:text-gold transition-colors"
              title="CMMC compliance + cleared hiring on one MSA"
            >
              <Shield className="w-3 h-3" />
              Bundle · CMMC + Hiring
            </Link>
            {session ? (
              <>
                <span className="hidden sm:inline text-xs font-mono text-muted-foreground" title={session.email}>
                  {session.email}
                </span>
                <Link href="/app/scouts">
                  <Button size="sm" className="bg-primary text-primary-foreground hover:bg-primary/90 gap-1.5">
                    Open app <ArrowRight className="w-3.5 h-3.5" />
                  </Button>
                </Link>
              </>
            ) : (
              <>
                <Link href="/sign-in" className="text-sm font-medium text-muted-foreground hover:text-foreground transition-colors">
                  Sign in
                </Link>
                <Link href="/sign-in">
                  <Button size="sm" className="bg-primary text-primary-foreground hover:bg-primary/90">
                    Get Started
                  </Button>
                </Link>
              </>
            )}
          </div>
        </div>
      </header>

      <main className="flex-1 pt-24 pb-16 px-6 relative">
        <AmbientBackground />
        <div className="max-w-7xl mx-auto relative z-10">
          {/* Cross-app recruiting nav — same chips visible on Moderation,
              AppLayout, and here so users can see at a glance how many jobs
              are pending review vs live on this board. */}
          <RecruitingNav current="board" />

          {/* Hero */}
          <div className="mb-8">
            <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full border border-primary/30 bg-primary/10 text-primary text-xs font-mono uppercase tracking-wider mb-4">
              <Briefcase className="w-3.5 h-3.5" />
              <span>Jobs · Public Board</span>
            </div>
            <h1 className="text-4xl md:text-5xl font-display font-bold leading-tight mb-3">
              {activeDiscipline ? (
                <>
                  {activeDiscipline.label} jobs.{" "}
                  <em className="gold-text not-italic md:italic">Aggregated and audited.</em>
                </>
              ) : (
                <>
                  Job Board.{" "}
                  <em className="gold-text not-italic md:italic">Aggregate, post, and route candidates.</em>
                </>
              )}
            </h1>
            <p className="text-base text-muted-foreground leading-relaxed max-w-3xl">
              {activeDiscipline
                ? activeDiscipline.blurb
                : "Aggregated listings from public board APIs (Greenhouse, Lever, Workable, SmartRecruiters, Ashby, Workday, BambooHR) plus your own postings."}
              {" "}Click <span className="text-foreground font-medium">Find people</span> on any
              job to open the Lead Finder and Pipeline (sign-in required — protects Hunter enrichment credits).
            </p>
            <div className="mt-4">
              <BpmPulse />
            </div>
            {activeDiscipline && (
              <div className="mt-4 inline-flex items-center gap-2 px-3 py-1.5 rounded-full border border-gold/40 bg-gold/10 text-xs font-mono">
                <span className="gold-text uppercase tracking-wider">Discipline filter</span>
                <span className="text-foreground/80">{activeDiscipline.label}</span>
                <button
                  type="button"
                  onClick={clearDiscipline}
                  className="ml-1 text-muted-foreground hover:text-foreground transition-colors"
                  title="Clear discipline filter"
                >
                  clear ×
                </button>
              </div>
            )}
          </div>

          {/* Domain ontology callout */}
          <motion.div {...reveal} className="mb-8 rounded-xl border border-gold/30 bg-gold/5 p-5">
            <div className="flex items-start gap-3">
              <div className="shrink-0 mt-0.5 w-8 h-8 rounded-lg bg-gold/15 flex items-center justify-center">
                <Layers className="w-4 h-4 gold-text" />
              </div>
              <div className="min-w-0">
                <div className="text-[11px] font-mono uppercase tracking-wider gold-text mb-1.5">
                  Domain ontology
                </div>
                <p className="text-sm text-foreground/90 leading-relaxed">
                  Every aggregated posting is resolved through the same typed model that powers Scouts,
                  Pipeline, and Scorecard — nuclear D&amp;D, reactor engineering, instrumentation, and
                  ICS-cybersecurity roles, skills, and accomplishments share one ontology. So
                  "Sr. Reactor Engineer" at NuScale and "Reactor Engineer II" at TVA collapse to the
                  same role node before scoring, and a Find-people click on either one hits the Lead
                  Finder with the right candidate template loaded.
                </p>
              </div>
            </div>
          </motion.div>

          {/* Integration status strip — only sources we actually have linked
              are advertised. Apollo and USAJobs are intentionally omitted
              until their keys are configured server-side. */}
          <motion.div {...reveal} className="flex flex-wrap gap-2 mb-8 items-center">
            <StatusPill name="Hunter" ok={!!status.hunter?.configured} />
            <StatusPill name="Greenhouse boards" ok openApi />
            <StatusPill name="Lever boards" ok openApi />
            <StatusPill name="Workable boards" ok openApi />
            <StatusPill name="SmartRecruiters" ok openApi />
            <StatusPill name="Ashby" ok openApi />
            <StatusPill name="Workday" ok openApi />
            <StatusPill name="BambooHR" ok openApi />
            <Button
              variant="outline" size="sm" className="ml-auto gap-1.5 border-gold/40 text-gold hover:bg-gold/10 hover:text-gold"
              onClick={() => setLocation("/app/finder")}
              title={session ? "Open Lead Finder" : "Sign-in required"}
            >
              Lead Finder &amp; Pipeline <ArrowRight className="w-3.5 h-3.5" />
            </Button>
          </motion.div>

          {/* Tabs */}
          <motion.div {...reveal}>
          <Tabs value={tab} onValueChange={(v) => setTab(v as SubTab)} className="space-y-6">
            <TabsList className="bg-card border border-border h-auto p-1">
              <TabsTrigger value="board" className="gap-2 data-[state=active]:bg-primary/10 data-[state=active]:text-primary">
                <Briefcase className="w-3.5 h-3.5" /> Job Board
              </TabsTrigger>
              <TabsTrigger value="postings" className="gap-2 data-[state=active]:bg-primary/10 data-[state=active]:text-primary">
                <Plus className="w-3.5 h-3.5" /> My Postings
              </TabsTrigger>
              <TabsTrigger value="leads" className="gap-2 data-[state=active]:bg-primary/10 data-[state=active]:text-primary">
                <Sparkles className="w-3.5 h-3.5" /> Contract Leads
              </TabsTrigger>
              <TabsTrigger value="saved" className="gap-2 data-[state=active]:bg-primary/10 data-[state=active]:text-primary">
                <Bookmark className="w-3.5 h-3.5" /> Saved
              </TabsTrigger>
              <TabsTrigger value="applications" className="gap-2 data-[state=active]:bg-primary/10 data-[state=active]:text-primary">
                <ClipboardList className="w-3.5 h-3.5" /> Applications
              </TabsTrigger>
            </TabsList>

            <TabsContent value="board" className="mt-0">
              <JobBoardTab onFindPeople={sendToLeadFinder} discipline={discipline} onSwitchToPostings={() => setTab("postings")} />
            </TabsContent>
            <TabsContent value="postings" className="mt-0">
              <MyPostingsTab />
            </TabsContent>
            <TabsContent value="leads" className="mt-0">
              <ContractLeadsTab />
            </TabsContent>
            <TabsContent value="saved" className="mt-0">
              <SavedJobsTab active={tab === "saved"} onFindPeople={sendToLeadFinder} />
            </TabsContent>
            <TabsContent value="applications" className="mt-0">
              <ApplicationsTab active={tab === "applications"} />
            </TabsContent>
          </Tabs>
          </motion.div>
        </div>
      </main>

      {/* Vertical playbooks — internal-linking module that points crawlers
          (and humans) at the four /vertical/* landing pages. Keeps the
          llms.txt "cross-linked from the Job Board" claim honest. */}
      <section className="bg-card/30 border-t border-border px-6 py-10">
        <div className="max-w-7xl mx-auto">
          <p className="text-xs font-mono uppercase tracking-wider text-muted-foreground mb-3">
            Explore vertical playbooks · The Worthy Lattice™
          </p>
          <div className="flex flex-wrap gap-2">
            <Link href="/vertical/nuclear-dd">
              <span className="text-sm rounded-full border border-primary/40 bg-primary/10 text-primary hover:bg-primary/20 px-4 py-1.5 cursor-pointer transition-colors">Nuclear D&amp;D →</span>
            </Link>
            <Link href="/vertical/reactor-engineering">
              <span className="text-sm rounded-full border border-border bg-card text-muted-foreground hover:bg-muted hover:text-foreground hover:border-primary/40 px-4 py-1.5 cursor-pointer transition-colors">Reactor Engineering →</span>
            </Link>
            <Link href="/vertical/ics-cybersecurity">
              <span className="text-sm rounded-full border border-border bg-card text-muted-foreground hover:bg-muted hover:text-foreground hover:border-primary/40 px-4 py-1.5 cursor-pointer transition-colors">ICS Cybersecurity →</span>
            </Link>
            <Link href="/vertical/medical">
              <span className="text-sm rounded-full border border-primary/40 bg-primary/10 text-primary hover:bg-primary/20 px-4 py-1.5 cursor-pointer transition-colors">Medical →</span>
            </Link>
          </div>
        </div>
      </section>

      <footer className="bg-background border-t border-border py-10 px-6">
        <div className="max-w-7xl mx-auto flex justify-center mb-6">
          <SdvosbBadge />
        </div>
        <div className="max-w-7xl mx-auto flex flex-col md:flex-row justify-between items-center gap-4">
          <div className="text-muted-foreground text-sm font-sans flex items-center gap-2">
            <Shield className="w-4 h-4 text-primary" />
            <span>An auditable AI systems product · <span className="text-foreground">Kojie family</span></span>
          </div>
          <div className="flex flex-wrap justify-center gap-6 text-sm font-mono">
            <a href="/kojie-tools/" className="text-muted-foreground hover:text-primary transition-colors">Kojie Tools</a>
            <a href="/" className="text-muted-foreground hover:text-primary transition-colors">Guardian QS</a>
            <a href="/autospec/" className="text-muted-foreground hover:text-primary transition-colors">AutoSpec</a>
          </div>
        </div>
      </footer>
    </div>
  );
}

function StatusPill({ name, ok, openApi }: { name: string; ok: boolean; openApi?: boolean }) {
  const cls = ok
    ? "border-primary/40 text-primary bg-primary/10"
    : "border-destructive/40 text-destructive bg-destructive/10";
  return (
    <span className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full border text-[11px] font-mono ${cls}`}>
      <span className={`w-1.5 h-1.5 rounded-full ${ok ? "bg-primary" : "bg-destructive"}`} />
      {name} · {ok ? (openApi ? "open API" : "configured") : "missing key"}
    </span>
  );
}

// ── JOB BOARD TAB ──────────────────────────────────────────────────────────
type Source = "greenhouse" | "lever" | "workable" | "smartrecruiters" | "ashby" | "workday" | "bamboohr" | "usajobs" | "google_jobs" | "jooble" | "adzuna";

// ─────────────────────────────────────────────────────────────────────────────
//  Featured-partner card — Brown Federal Services.
//
//  BFS's careers page lives on Paycom (a JS SPA), so we can't auto-pull
//  their roles. Instead, an operator manually pastes title + apply-URL into
//  the admin form below; the API upserts into recruiting_aggregated_jobs
//  with source='partner-bfs' so the row also shows up in the main board
//  list (and is hoisted to the top by the `partner-bfs` filter below).
//
//  Public visitors see only the brand card + role list + apply links.
//  Admins (session.isAdmin === true) also see the add/remove form.
// ─────────────────────────────────────────────────────────────────────────────
type BfsJob = {
  id: number; externalId: string; title: string; department: string | null;
  location: string | null; workType: string | null; applyUrl: string;
  description: string | null; companyName: string | null;
  source: string; boardToken: string; postedAt: string | null; fetchedAt: string;
};
type BfsPartner = {
  source: string; boardToken: string; companyName: string;
  website: string; careersUrl: string; tagline: string; description: string;
};

function FeaturedPartnerBFS({ isAdmin, onChange }: { isAdmin: boolean; onChange: () => void }) {
  const [partner, setPartner] = useState<BfsPartner | null>(null);
  const [jobs, setJobs] = useState<BfsJob[]>([]);
  const [showForm, setShowForm] = useState(false);
  const initForm = { externalId: "", title: "", location: "", department: "", workType: "", applyUrl: "" };
  const [form, setForm] = useState(initForm);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ tone: "ok" | "err"; text: string } | null>(null);

  const reload = async () => {
    try {
      const r = await fetch(`${API_BASE}/api/recruiting/partner-bfs/featured`);
      const d = await r.json();
      setPartner(d.partner ?? null);
      setJobs(Array.isArray(d.jobs) ? d.jobs : []);
    } catch { /* render still works without the data — partner stays null */ }
  };
  useEffect(() => { reload(); }, []);

  const submit = async () => {
    const externalId = form.externalId.trim() || `bfs-${Date.now()}`;
    if (!form.title.trim() || !form.applyUrl.trim()) {
      setMsg({ tone: "err", text: "Title and apply URL are required." });
      return;
    }
    setBusy(true); setMsg(null);
    try {
      const r = await fetch(`${API_BASE}/api/recruiting/partner-bfs/jobs`, {
        method: "POST",
        headers: { "Content-Type": "application/json", ...apiHeaders(), ...authHeaders() },
        body: JSON.stringify({
          externalId, title: form.title.trim(), applyUrl: form.applyUrl.trim(),
          location: form.location.trim() || undefined,
          department: form.department.trim() || undefined,
          workType: form.workType.trim() || undefined,
        }),
      });
      const j = await r.json().catch(() => ({} as any));
      if (!r.ok) { setMsg({ tone: "err", text: j.error || `HTTP ${r.status}` }); return; }
      setMsg({ tone: "ok", text: "Saved." });
      setForm(initForm);
      await reload();
      onChange();  // trigger parent board reload so the row appears in the main list too
    } catch (e: any) {
      setMsg({ tone: "err", text: e?.message ?? "Save failed." });
    } finally {
      setBusy(false);
    }
  };

  const remove = async (externalId: string) => {
    if (!confirm(`Remove "${externalId}" from BFS featured jobs?`)) return;
    try {
      const r = await fetch(`${API_BASE}/api/recruiting/partner-bfs/jobs/${encodeURIComponent(externalId)}`, {
        method: "DELETE",
        headers: { ...apiHeaders(), ...authHeaders() },
      });
      if (!r.ok) { alert(`HTTP ${r.status}`); return; }
      await reload();
      onChange();
    } catch (e: any) { alert(e?.message ?? "Delete failed."); }
  };

  if (!partner) return null;

  return (
    <div className="rounded-xl border-2 border-gold/50 bg-gradient-to-br from-gold/5 via-card to-card p-5">
      <div className="flex items-start justify-between gap-4 mb-3">
        <div className="min-w-0">
          <div className="text-[11px] font-mono uppercase tracking-wider text-gold mb-1.5">
            ★ Featured Partner Employer
          </div>
          <div className="font-display text-2xl font-bold leading-tight">
            {partner.companyName}
          </div>
          <div className="text-sm text-foreground/80 mt-0.5">{partner.tagline}</div>
        </div>
        <div className="shrink-0 flex flex-col items-end gap-1.5">
          <a
            href={partner.careersUrl} target="_blank" rel="noreferrer"
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-gold text-background text-xs font-medium hover:bg-gold/90 transition-colors"
          >
            View all openings <ExternalLink className="w-3 h-3" />
          </a>
          <a
            href={partner.website} target="_blank" rel="noreferrer"
            className="text-[11px] text-muted-foreground hover:text-foreground inline-flex items-center gap-1"
          >
            brownfederalservices.com <ExternalLink className="w-2.5 h-2.5" />
          </a>
        </div>
      </div>
      <p className="text-xs text-muted-foreground leading-relaxed mb-3">{partner.description}</p>

      {jobs.length > 0 && (
        <div className="grid gap-1.5 mb-1">
          {jobs.map((j) => (
            <div key={j.id} className="flex items-center gap-2 rounded-md bg-card/60 border border-border px-3 py-2">
              <span className="shrink-0 px-1.5 py-0.5 rounded text-[9.5px] font-mono tracking-widest bg-gold/15 text-gold border border-gold/40">
                BFS
              </span>
              <div className="flex-1 min-w-0">
                <div className="text-sm font-medium truncate">{j.title}</div>
                <div className="text-[11px] text-muted-foreground truncate">
                  {[j.department, j.location, j.workType].filter(Boolean).join(" · ") || "Open role"}
                </div>
              </div>
              <a
                href={j.applyUrl} target="_blank" rel="noreferrer"
                className="shrink-0 text-[11.5px] text-primary hover:underline inline-flex items-center gap-1"
              >
                Apply <ExternalLink className="w-3 h-3" />
              </a>
              {isAdmin && (
                <button
                  onClick={() => remove(j.externalId)}
                  className="shrink-0 text-[10.5px] text-muted-foreground hover:text-destructive border border-border rounded px-1.5 py-0.5"
                  title={`Remove ${j.externalId}`}
                >
                  Remove
                </button>
              )}
            </div>
          ))}
        </div>
      )}

      {isAdmin && (
        <div className="mt-3 pt-3 border-t border-border/60">
          {!showForm ? (
            <button
              onClick={() => { setShowForm(true); setMsg(null); }}
              className="inline-flex items-center gap-1.5 text-xs text-primary hover:underline"
            >
              <Plus className="w-3 h-3" /> Add a BFS role
            </button>
          ) : (
            <div className="space-y-2">
              <div className="text-[11px] font-mono uppercase tracking-wider text-muted-foreground">
                Admin · Add Brown Federal Services role
              </div>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-2">
                <Input placeholder="Title (e.g. Senior RP Technician)"
                  value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} />
                <Input placeholder="Apply URL (Paycom deep link, or careers page)"
                  value={form.applyUrl} onChange={(e) => setForm({ ...form, applyUrl: e.target.value })} />
                <Input placeholder="Location (e.g. Oak Ridge, TN)"
                  value={form.location} onChange={(e) => setForm({ ...form, location: e.target.value })} />
                <Input placeholder="Department (optional)"
                  value={form.department} onChange={(e) => setForm({ ...form, department: e.target.value })} />
                <Input placeholder="Work type (onsite / remote / hybrid)"
                  value={form.workType} onChange={(e) => setForm({ ...form, workType: e.target.value })} />
                <Input placeholder="External ID (auto if blank — re-paste same ID to edit)"
                  value={form.externalId} onChange={(e) => setForm({ ...form, externalId: e.target.value })} />
              </div>
              <div className="flex items-center gap-2">
                <Button size="sm" onClick={submit} disabled={busy} className="gap-1.5">
                  {busy ? <Loader2 className="w-3 h-3 animate-spin" /> : <CheckCircle2 className="w-3 h-3" />}
                  {busy ? "Saving…" : "Save role"}
                </Button>
                <Button size="sm" variant="ghost" onClick={() => { setShowForm(false); setMsg(null); setForm(initForm); }}>
                  Cancel
                </Button>
                {msg && (
                  <span className={`text-xs font-mono ${msg.tone === "err" ? "text-destructive" : "text-primary"}`}>
                    {msg.text}
                  </span>
                )}
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}

// ─────────────────────────────────────────────────────────────────────────────
//  Featured-partner card — Next Logical Step (NLS).
//
//  NLS's two construction project-controls roles are static (served by
//  /api/recruiting/partner-nls/featured), so this card is read-only — no
//  admin form. "Apply" funnels the candidate into the in-app /match page
//  (upload résumé → matched against open scouts + the job board), which is
//  how Kojie routes matched candidates to NLS. A secondary email icon keeps
//  the honest direct-to-NLS path; "View all openings" links to the full JDs
//  on the Guardian QS partner careers page.
// ─────────────────────────────────────────────────────────────────────────────
function FeaturedPartnerNLS() {
  const [partner, setPartner] = useState<BfsPartner | null>(null);
  const [jobs, setJobs] = useState<BfsJob[]>([]);

  useEffect(() => {
    let alive = true;
    (async () => {
      try {
        const r = await fetch(`${API_BASE}/api/recruiting/partner-nls/featured`);
        if (!r.ok) throw new Error(`HTTP ${r.status}`);
        const d = await r.json();
        if (!alive) return;
        setPartner(d.partner ?? null);
        setJobs(Array.isArray(d.jobs) ? d.jobs : []);
      } catch { /* render still works without the data — partner stays null */ }
    })();
    return () => { alive = false; };
  }, []);

  if (!partner) return null;

  return (
    <div className="rounded-xl border-2 border-gold/50 bg-gradient-to-br from-gold/5 via-card to-card p-5">
      <div className="flex items-start justify-between gap-4 mb-3">
        <div className="min-w-0">
          <div className="text-[11px] font-mono uppercase tracking-wider text-gold mb-1.5">
            ★ Featured Partner Employer
          </div>
          <div className="font-display text-2xl font-bold leading-tight">
            {partner.companyName}
          </div>
          <div className="text-sm text-foreground/80 mt-0.5">{partner.tagline}</div>
        </div>
        <div className="shrink-0 flex flex-col items-end gap-1.5">
          <a
            href={partner.careersUrl} target="_blank" rel="noreferrer"
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-gold text-background text-xs font-medium hover:bg-gold/90 transition-colors"
          >
            View all openings <ExternalLink className="w-3 h-3" />
          </a>
          <a
            href={partner.website} target="_blank" rel="noreferrer"
            className="text-[11px] text-muted-foreground hover:text-foreground inline-flex items-center gap-1"
          >
            nls.solutions <ExternalLink className="w-2.5 h-2.5" />
          </a>
        </div>
      </div>
      <p className="text-xs text-muted-foreground leading-relaxed mb-3">{partner.description}</p>

      {jobs.length > 0 && (
        <div className="grid gap-1.5 mb-1">
          {jobs.map((j) => (
            <div key={j.id} className="flex items-center gap-2 rounded-md bg-card/60 border border-border px-3 py-2">
              <span className="shrink-0 px-1.5 py-0.5 rounded text-[9.5px] font-mono tracking-widest bg-gold/15 text-gold border border-gold/40">
                NLS
              </span>
              <div className="flex-1 min-w-0">
                <div className="text-sm font-medium truncate">{j.title}</div>
                <div className="text-[11px] text-muted-foreground truncate">
                  {[j.department, j.location, j.workType].filter(Boolean).join(" · ") || "Open role"}
                </div>
              </div>
              <div className="shrink-0 flex items-center gap-2">
                <Link
                  href="/match"
                  className="inline-flex items-center gap-1 rounded-md bg-primary/15 border border-primary/40 text-primary px-2.5 py-1 text-[11.5px] font-medium hover:bg-primary/25 transition-colors"
                >
                  Apply <ArrowRight className="w-3 h-3" />
                </Link>
                <a
                  href={j.applyUrl} target="_blank" rel="noreferrer"
                  title="Prefer to apply directly? Email NLS."
                  className="text-muted-foreground hover:text-foreground inline-flex items-center"
                >
                  <Mail className="w-3.5 h-3.5" />
                </a>
              </div>
            </div>
          ))}
          <p className="text-[10.5px] text-muted-foreground mt-1 leading-relaxed">
            <span className="text-primary font-medium">Apply</span> takes you to the match page to upload your résumé —
            we score you against every open scout and the live job board, then route strong matches to our recruiter
            team for NLS consideration. Prefer to apply directly? Use the <Mail className="inline w-3 h-3 -mt-0.5" /> email link.
          </p>
        </div>
      )}
    </div>
  );
}

// ─────────────────────────────────────────────────────────────────────────────
//  Featured-partner card — Brown AI.
//
//  Brown AI trains and places AI Forward Deployed Engineers (FDEs). Roles are
//  manually curated by an operator via the admin form (same pattern as BFS).
//  The apply URL routes candidates to the 30-day FDE curriculum page so they
//  can self-assess before applying.
// ─────────────────────────────────────────────────────────────────────────────
function FeaturedPartnerBrownAI({ isAdmin, onChange }: { isAdmin: boolean; onChange: () => void }) {
  const [partner, setPartner] = useState<BfsPartner | null>(null);
  const [jobs, setJobs] = useState<BfsJob[]>([]);
  const [showForm, setShowForm] = useState(false);
  const initForm = { externalId: "", title: "", location: "", department: "", workType: "", applyUrl: "" };
  const [form, setForm] = useState(initForm);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ tone: "ok" | "err"; text: string } | null>(null);

  const reload = async () => {
    try {
      const r = await fetch(`${API_BASE}/api/recruiting/partner-brown-ai/featured`);
      const d = await r.json();
      setPartner(d.partner ?? null);
      setJobs(Array.isArray(d.jobs) ? d.jobs : []);
    } catch { /* render still works without the data */ }
  };
  useEffect(() => { reload(); }, []);

  const submit = async () => {
    const externalId = form.externalId.trim() || `brown-ai-${Date.now()}`;
    if (!form.title.trim() || !form.applyUrl.trim()) {
      setMsg({ tone: "err", text: "Title and apply URL are required." });
      return;
    }
    setBusy(true); setMsg(null);
    try {
      const r = await fetch(`${API_BASE}/api/recruiting/partner-brown-ai/jobs`, {
        method: "POST",
        headers: { "Content-Type": "application/json", ...apiHeaders(), ...authHeaders() },
        body: JSON.stringify({
          externalId, title: form.title.trim(), applyUrl: form.applyUrl.trim(),
          location: form.location.trim() || undefined,
          department: form.department.trim() || undefined,
          workType: form.workType.trim() || undefined,
        }),
      });
      const j = await r.json().catch(() => ({} as any));
      if (!r.ok) { setMsg({ tone: "err", text: j.error || `HTTP ${r.status}` }); return; }
      setMsg({ tone: "ok", text: "Saved." });
      setForm(initForm);
      await reload();
      onChange();
    } catch (e: any) {
      setMsg({ tone: "err", text: e?.message ?? "Save failed." });
    } finally {
      setBusy(false);
    }
  };

  const remove = async (externalId: string) => {
    if (!confirm(`Remove "${externalId}" from Brown AI featured jobs?`)) return;
    try {
      const r = await fetch(`${API_BASE}/api/recruiting/partner-brown-ai/jobs/${encodeURIComponent(externalId)}`, {
        method: "DELETE",
        headers: { ...apiHeaders(), ...authHeaders() },
      });
      if (!r.ok) { alert(`HTTP ${r.status}`); return; }
      await reload();
      onChange();
    } catch (e: any) { alert(e?.message ?? "Delete failed."); }
  };

  if (!partner) return null;

  return (
    <div className="rounded-xl border-2 border-cyan-500/40 bg-gradient-to-br from-cyan-500/5 via-card to-card p-5">
      <div className="flex items-start justify-between gap-4 mb-3">
        <div className="min-w-0">
          <div className="text-[11px] font-mono uppercase tracking-wider text-cyan-400 mb-1.5">
            ★ Featured Partner Employer · AI / FDE
          </div>
          <div className="font-display text-2xl font-bold leading-tight">
            {partner.companyName}
          </div>
          <div className="text-sm text-foreground/80 mt-0.5">{partner.tagline}</div>
        </div>
        <div className="shrink-0 flex flex-col items-end gap-1.5">
          <Link
            href="/brown-ai"
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-cyan-500/20 border border-cyan-500/50 text-cyan-300 text-xs font-semibold hover:bg-cyan-500/30 transition-colors"
          >
            Partner page + installer →
          </Link>
          <a
            href={partner.careersUrl} target="_blank" rel="noreferrer"
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-border text-muted-foreground text-xs font-medium hover:text-foreground transition-colors"
          >
            FDE curriculum <ExternalLink className="w-3 h-3" />
          </a>
        </div>
      </div>
      <p className="text-xs text-muted-foreground leading-relaxed mb-3">{partner.description}</p>

      {jobs.length > 0 && (
        <div className="grid gap-1.5 mb-1">
          {jobs.map((j) => (
            <div key={j.id} className="flex items-center gap-2 rounded-md bg-card/60 border border-border px-3 py-2">
              <span className="shrink-0 px-1.5 py-0.5 rounded text-[9.5px] font-mono tracking-widest bg-cyan-500/15 text-cyan-400 border border-cyan-500/40">
                AI
              </span>
              <div className="flex-1 min-w-0">
                <div className="text-sm font-medium truncate">{j.title}</div>
                <div className="text-[11px] text-muted-foreground truncate">
                  {[j.department, j.location, j.workType].filter(Boolean).join(" · ") || "Open role"}
                </div>
              </div>
              <div className="shrink-0 flex items-center gap-2">
                <Link
                  href="/match"
                  className="inline-flex items-center gap-1 rounded-md bg-cyan-500/15 border border-cyan-500/40 text-cyan-300 px-2.5 py-1 text-[11.5px] font-medium hover:bg-cyan-500/25 transition-colors"
                >
                  Apply <ArrowRight className="w-3 h-3" />
                </Link>
                <a
                  href={j.applyUrl} target="_blank" rel="noreferrer"
                  title="View full curriculum"
                  className="text-muted-foreground hover:text-foreground inline-flex items-center"
                >
                  <ExternalLink className="w-3.5 h-3.5" />
                </a>
              </div>
              {isAdmin && (
                <button
                  onClick={() => remove(j.externalId)}
                  className="shrink-0 text-[10.5px] text-muted-foreground hover:text-destructive border border-border rounded px-1.5 py-0.5"
                  title={`Remove ${j.externalId}`}
                >
                  Remove
                </button>
              )}
            </div>
          ))}
          <p className="text-[10.5px] text-muted-foreground mt-1 leading-relaxed">
            <span className="text-cyan-400 font-medium">Apply</span> uploads your résumé for matching against all open scouts.
            Strong FDE matches are routed to the Brown AI team. Prefer to review the curriculum first?
            Use the <ExternalLink className="inline w-3 h-3 -mt-0.5" /> link above.
          </p>
        </div>
      )}

      {isAdmin && (
        <div className="mt-3 pt-3 border-t border-border/60">
          {!showForm ? (
            <button
              onClick={() => { setShowForm(true); setMsg(null); }}
              className="inline-flex items-center gap-1.5 text-xs text-cyan-400 hover:underline"
            >
              <Plus className="w-3 h-3" /> Add a Brown AI role
            </button>
          ) : (
            <div className="space-y-2">
              <div className="text-[11px] font-mono uppercase tracking-wider text-muted-foreground">
                Admin · Add Brown AI role
              </div>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-2">
                <Input placeholder="Title (e.g. AI Forward Deployed Engineer)"
                  value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} />
                <Input placeholder="Apply URL (curriculum or job page)"
                  value={form.applyUrl} onChange={(e) => setForm({ ...form, applyUrl: e.target.value })} />
                <Input placeholder="Location (e.g. Remote)"
                  value={form.location} onChange={(e) => setForm({ ...form, location: e.target.value })} />
                <Input placeholder="Department (optional)"
                  value={form.department} onChange={(e) => setForm({ ...form, department: e.target.value })} />
                <Input placeholder="Work type (remote / onsite / hybrid)"
                  value={form.workType} onChange={(e) => setForm({ ...form, workType: e.target.value })} />
                <Input placeholder="External ID (auto if blank)"
                  value={form.externalId} onChange={(e) => setForm({ ...form, externalId: e.target.value })} />
              </div>
              <div className="flex items-center gap-2">
                <Button size="sm" onClick={submit} disabled={busy} className="gap-1.5">
                  {busy ? <Loader2 className="w-3 h-3 animate-spin" /> : <CheckCircle2 className="w-3 h-3" />}
                  {busy ? "Saving…" : "Save role"}
                </Button>
                <Button size="sm" variant="ghost" onClick={() => { setShowForm(false); setMsg(null); setForm(initForm); }}>
                  Cancel
                </Button>
                {msg && (
                  <span className={`text-xs font-mono ${msg.tone === "err" ? "text-destructive" : "text-primary"}`}>
                    {msg.text}
                  </span>
                )}
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}

function JobBoardTab({ onFindPeople, discipline, onSwitchToPostings }: { onFindPeople: (job: any) => void; discipline: DisciplineId | null; onSwitchToPostings: () => void }) {
  const session = useSession();
  // Clone & Revise — admin-only rewrite path. Click on an aggregated card
  // opens a dialog with source preview + persona input; on apply we stash
  // the proposal in sessionStorage and switch to the My Postings tab,
  // where MyPostingsTab's mount effect picks it up and prefills the form.
  // Same handoff style as the find-people prefill bridge (line ~238).
  const [cloneSource, setCloneSource] = useState<any | null>(null);
  const [aggJobs, setAggJobs] = useState<any[]>([]);
  const [ownJobs, setOwnJobs] = useState<any[]>([]);
  const [source, setSource] = useState<Source>("greenhouse");
  const [boardToken, setBoardToken] = useState("");
  const [loading, setLoading] = useState(false);
  const [filter, setFilter] = useState("");
  const [locationFilter, setLocationFilter] = useState<string>("__all");
  // Clearance facet — null = "any". Inferred from posting text via
  // CLEARANCE_MATCHERS; composes with discipline + text + location filters.
  const [clearanceFilter, setClearanceFilter] = useState<ClearanceId | null>(null);
  // Sort selector — three modes:
  //   "default" — fetched order (BFS-featured then most-recent fetchedAt)
  //   "pay"     — descending by salaryRankValue (nulls bucket to the end)
  //   "w"       — descending by computed W against the visitor's resume
  //               (only meaningful when myResume is present; the option
  //               is hidden in the dropdown otherwise)
  const [sortBy, setSortBy] = useState<"default" | "pay" | "w">("default");
  const [msg, setMsg] = useState<{ tone: "ok" | "err"; text: string } | null>(null);
  // Saved-jobs set — Set<aggJobId> so bookmark toggling is O(1). Loaded on
  // mount alongside reload(); kept in sync via optimistic update on toggle.
  // Same owner key as the rest of the recruiting router (verified email or
  // guest:<X-Recruiting-Session>), so anonymous bookmarks survive reloads.
  const [savedSet, setSavedSet] = useState<Set<number>>(new Set());
  const [savedBusy, setSavedBusy] = useState<Set<number>>(new Set());
  const toggleSaved = async (aggJobId: number) => {
    if (!aggJobId || savedBusy.has(aggJobId)) return;
    const isSaved = savedSet.has(aggJobId);
    setSavedBusy((prev) => { const n = new Set(prev); n.add(aggJobId); return n; });
    // Optimistic — flip immediately, roll back on failure.
    setSavedSet((prev) => {
      const n = new Set(prev);
      if (isSaved) n.delete(aggJobId); else n.add(aggJobId);
      return n;
    });
    try {
      if (isSaved) await unsaveJob(aggJobId);
      else await saveJob(aggJobId);
    } catch (e: any) {
      // Roll back the optimistic flip on error so the icon reflects truth.
      setSavedSet((prev) => {
        const n = new Set(prev);
        if (isSaved) n.add(aggJobId); else n.delete(aggJobId);
        return n;
      });
      setMsg({ tone: "err", text: `Bookmark failed: ${e?.message ?? "unknown"}` });
    } finally {
      setSavedBusy((prev) => { const n = new Set(prev); n.delete(aggJobId); return n; });
    }
  };
  // Resume-on-file for the current owner. Drives the "Apply with my resume"
  // button on own-job cards: present -> one-click apply; absent -> inline
  // upload flow that uses the same `uploadMyResume` helper as /match.
  const [myResume, setMyResume] = useState<UserResume | null>(null);
  // Per-job apply state — keyed by the recruiting_jobs.id so concurrent
  // applies on different cards don't collide.
  type ApplyState =
    | { status: "idle" }
    | { status: "uploading" }
    | { status: "applying" }
    | { status: "applied"; already: boolean; emailed: boolean }
    | { status: "error"; message: string };
  const [applyState, setApplyState] = useState<Record<number, ApplyState>>({});
  const setJobApplyState = (id: number, s: ApplyState) =>
    setApplyState((prev) => ({ ...prev, [id]: s }));

  // Probe for existing resume once on mount. Silent on 404/401 — the absence
  // is just signal to render the upload UX inline on each apply attempt.
  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const r = await getMyResume();
        if (!cancelled && r.resume) setMyResume(r.resume);
      } catch { /* 401 for fully-anonymous guests is expected — ignore */ }
    })();
    return () => { cancelled = true; };
  }, []);

  // Single entrypoint for the per-card Apply button. Handles all four
  // states: (a) no resume yet -> open file picker -> upload -> apply;
  // (b) resume on file -> apply directly; (c) server returns no_resume
  // mid-flow (race: another tab deleted it) -> fall through to upload;
  // (d) all error paths -> per-card error message.
  const applyToOwnJob = async (jobId: number, file?: File) => {
    try {
      if (file) {
        if (file.size > 20 * 1024 * 1024) {
          setJobApplyState(jobId, { status: "error", message: "Resume larger than 20 MB — try a smaller PDF/DOCX." });
          return;
        }
        setJobApplyState(jobId, { status: "uploading" });
        const up = await uploadMyResume(file);
        if (!up.resume) throw new Error("Upload returned no resume");
        setMyResume(up.resume);
      }
      setJobApplyState(jobId, { status: "applying" });
      const r = await applyMyResumeToOwnJob(jobId);
      setJobApplyState(jobId, {
        status: "applied",
        already: !!r.alreadySubmitted,
        emailed: r.application?.status === "emailed",
      });
    } catch (err: any) {
      // Recognize the structured "no_resume" signal — the server returns
      // 404 with {error:"no_resume"} when the apply happens before any
      // upload. Surface the file picker prompt instead of a scary error.
      const msg = String(err?.message ?? err);
      if (/no_resume/.test(msg)) {
        setJobApplyState(jobId, { status: "error", message: "Click again and choose a resume to upload." });
        setMyResume(null);
      } else {
        setJobApplyState(jobId, { status: "error", message: msg });
      }
    }
  };

  const asArray = (x: unknown) => (Array.isArray(x) ? x : []);
  const reload = () => {
    fetch(`${API_BASE}/api/recruiting/jobs/aggregated`, { headers: apiHeaders() })
      .then((r) => r.json()).then((d) => setAggJobs(asArray(d))).catch(() => {});
    fetch(`${API_BASE}/api/recruiting/jobs?status=open`, { headers: apiHeaders() })
      .then((r) => r.json()).then((d) => setOwnJobs(asArray(d))).catch(() => {});
    // Hydrate the saved-set so bookmark icons render correctly on first
    // paint. Silent on 401 — a fresh anonymous session simply has none.
    listSavedJobs()
      .then((r) => setSavedSet(new Set(r.savedJobs.map((s) => s.id))))
      .catch(() => {});
  };
  useEffect(() => { reload(); }, []);

  const aggregate = async () => {
    if (!boardToken.trim()) return;
    setLoading(true); setMsg(null);
    try {
      const r = await fetch(`${API_BASE}/api/recruiting/jobs/aggregate`, {
        method: "POST",
        headers: apiHeaders(),
        body: JSON.stringify({ source, boardToken: boardToken.trim() }),
      });
      const j = await r.json().catch(() => ({} as any));
      if (!r.ok) setMsg({ tone: "err", text: `Error: ${j.error || j.message || `HTTP ${r.status}`}` });
      else {
        const removedSuffix = j.removed ? ` · ${j.removed} stale removed` : "";
        setMsg({ tone: "ok", text: `Pulled ${j.fetched} jobs · ${j.upserted} saved${removedSuffix}` });
        reload();
      }
    } catch (e: any) {
      setMsg({ tone: "err", text: `Error: ${e.message}` });
    } finally {
      setLoading(false);
    }
  };

  const allJobs = [
    ...ownJobs.map((j) => ({ ...j, _kind: "own" as const })),
    ...aggJobs.map((j) => ({ ...j, _kind: "agg" as const })),
  ];

  // Unique location list for the sort dropdown. We dedupe case-insensitively
  // but preserve the first-seen casing for display.
  const locationOptions = (() => {
    const seen = new Map<string, string>();
    for (const j of allJobs) {
      const raw = String(j.location ?? "").trim();
      if (!raw) continue;
      const key = raw.toLowerCase();
      if (!seen.has(key)) seen.set(key, raw);
    }
    return Array.from(seen.values()).sort((a, b) => a.localeCompare(b));
  })();

  const textFiltered = filter
    ? allJobs.filter((j) =>
        `${j.title} ${j.companyName ?? ""} ${j.location ?? ""}`.toLowerCase().includes(filter.toLowerCase()))
    : allJobs;

  // Discipline facet — strict narrowing by curated regex (DISCIPLINE_MATCHERS).
  // Applied AFTER the user's text filter so both compose. When no postings
  // match the discipline yet (empty board / nothing pulled), we still
  // narrow to [] — the empty-state copy below explains how to pull from
  // a board, which is exactly what we want googlebot to see on a facet URL.
  const disciplineFiltered = discipline
    ? textFiltered.filter((j) => matchesDiscipline(j, discipline))
    : textFiltered;

  // When a specific location is picked, hoist matching rows to the top
  // (stable order within each group) so the user sees relevant postings
  // first without losing visibility of the rest of the board.
  const locationFiltered = locationFilter === "__all"
    ? disciplineFiltered
    : (() => {
        const want = locationFilter.toLowerCase();
        const match: typeof disciplineFiltered = [];
        const rest: typeof disciplineFiltered = [];
        for (const j of disciplineFiltered) {
          if (String(j.location ?? "").toLowerCase().includes(want)) match.push(j);
          else rest.push(j);
        }
        return [...match, ...rest];
      })();

  // Clearance facet — inferred-text match against the wording recruiters use
  // in the posting body. Applied after location so the chip narrows whatever
  // the user already filtered down to.
  const clearanceFiltered = clearanceFilter
    ? locationFiltered.filter((j) => matchesClearance(j, clearanceFilter))
    : locationFiltered;

  // Featured-partner promotion — hoist BFS-sourced rows to the very top of
  // the board (stable order). Independent of and applied after the location
  // sort so a partner row never gets buried by a location filter.
  const featuredSorted = (() => {
    const featured: typeof clearanceFiltered = [];
    const rest: typeof clearanceFiltered = [];
    for (const j of clearanceFiltered) {
      if (String((j as any).source ?? "").toLowerCase() === "partner-bfs") featured.push(j);
      else rest.push(j);
    }
    return [...featured, ...rest];
  })();

  // ── Candidate W-score map (keyed `${_kind}-${id}`) ───────────────────────
  // Compute W for every card whenever the filtered set or the resume
  // changes. Percentile rank against the currently-visible set, not the
  // full board — the "top 12%" cue is more honest when "top" means "of
  // what you can see," not "of 500 unrelated rows you filtered away."
  const parsedResume: ResumeForScoring | null = myResume?.parsed
    ? {
        skills: (myResume.parsed as any).skills ?? null,
        currentTitle: (myResume.parsed as any).currentTitle ?? null,
        summary: (myResume.parsed as any).summary ?? null,
      }
    : null;
  const wMap: Map<string, { W: number; pct: number; matched: string[] }> = (() => {
    const m = new Map<string, { W: number; pct: number; matched: string[] }>();
    if (!parsedResume) return m;
    const scored: Array<{ key: string; W: number; matched: string[] }> = [];
    for (const j of featuredSorted) {
      const s = computeWForJob(parsedResume, j);
      if (!s) continue;
      scored.push({ key: `${(j as any)._kind}-${(j as any).id}`, W: s.W, matched: s.matched });
    }
    if (scored.length === 0) return m;
    const ranked = [...scored].sort((a, b) => b.W - a.W);
    // Percentile as "you beat X% of visible postings" — rank 0 beats
    // (N-1)/N of the field. Floor at 1% so the chip never reads
    // "top 0%" (which test readers consistently misread as worst).
    // The top card gets a "Best match" label rendered separately.
    ranked.forEach((x, i) => {
      const beats = ranked.length > 1 ? (ranked.length - 1 - i) / (ranked.length - 1) : 0;
      const pct = Math.max(1, Math.round((1 - beats) * 100));
      m.set(x.key, { W: x.W, pct, matched: x.matched });
    });
    return m;
  })();
  // Track the single best-match key so the card-row renderer can swap
  // "top 1%" for the more confident "Best match" label.
  const bestMatchKey: string | null = (() => {
    if (!parsedResume) return null;
    let bestKey: string | null = null;
    let bestW = -1;
    for (const [k, v] of wMap) {
      if (v.W > bestW) { bestW = v.W; bestKey = k; }
    }
    return bestKey;
  })();

  // Final sort pass — applied AFTER the featured-partner hoist so the
  // partner row keeps its position UNLESS the user explicitly picks
  // pay or W sort (an explicit sort overrides the feature, by design).
  const filtered = (() => {
    if (sortBy === "pay") {
      return [...featuredSorted].sort((a, b) => {
        const av = salaryRankValue(a);
        const bv = salaryRankValue(b);
        // Nulls (zero) to the end — null pay means we genuinely don't know,
        // not "this job pays $0", so it doesn't belong at the bottom of a
        // numeric range comparison.
        if (av === 0 && bv === 0) return 0;
        if (av === 0) return 1;
        if (bv === 0) return -1;
        return bv - av;
      });
    }
    if (sortBy === "w" && parsedResume) {
      return [...featuredSorted].sort((a, b) => {
        const av = wMap.get(`${(a as any)._kind}-${(a as any).id}`)?.W ?? -1;
        const bv = wMap.get(`${(b as any)._kind}-${(b as any).id}`)?.W ?? -1;
        return bv - av;
      });
    }
    return featuredSorted;
  })();

  const SOURCE_META: Record<Source, { placeholder: string; hint: React.ReactNode }> = {
    greenhouse:      { placeholder: "Board token (e.g. 'anthropic', 'openai', 'stripe')",     hint: <>Find the slug at <code className="font-mono text-foreground/70">boards.greenhouse.io/&lt;slug&gt;</code>.</> },
    lever:           { placeholder: "Lever company slug (e.g. 'spotify', 'netflix')",         hint: <>Find the slug at <code className="font-mono text-foreground/70">jobs.lever.co/&lt;slug&gt;</code>.</> },
    workable:        { placeholder: "Workable subdomain (e.g. 'shopify', 'remote')",          hint: <>Find the slug at <code className="font-mono text-foreground/70">apply.workable.com/&lt;slug&gt;</code>.</> },
    smartrecruiters: { placeholder: "SmartRecruiters company name (e.g. 'BWXTechnologies')",  hint: <>Use the company name as it appears at <code className="font-mono text-foreground/70">careers.smartrecruiters.com/&lt;name&gt;</code>.</> },
    ashby:           { placeholder: "Ashby company slug (e.g. 'radiant', 'notion')",          hint: <>Find the slug at <code className="font-mono text-foreground/70">jobs.ashbyhq.com/&lt;slug&gt;</code>.</> },
    workday:         { placeholder: "Workday host/site (e.g. 'bechtel.wd1/Bechtel_Careers')", hint: <>Format is <code className="font-mono text-foreground/70">&lt;host-prefix&gt;/&lt;site&gt;</code>. Examples for D&amp;D primes: <code className="font-mono">bechtel.wd1/Bechtel_Careers</code>, <code className="font-mono">fluor.wd5/Fluor_External</code>, <code className="font-mono">amentum.wd1/Amentum_Careers</code>, <code className="font-mono">jacobs.wd1/Jacobs</code>. The host-prefix is the subdomain before <code>.myworkdayjobs.com</code>.</> },
    bamboohr:        { placeholder: "BambooHR subdomain (e.g. 'ovivo', 'studsvik')",          hint: <>Find the slug at <code className="font-mono text-foreground/70">&lt;slug&gt;.bamboohr.com/careers</code>. Mid-market firms (under ~1,000 employees) often run BambooHR — useful for the smaller D&amp;D specialty shops.</> },
    usajobs:         { placeholder: "Search keyword (e.g. 'criticality safety')",             hint: <>Federal-wide search via <code className="font-mono text-foreground/70">data.usajobs.gov</code>. Type a keyword and we'll pull up to 100 matching open postings across every agency — try <code className="font-mono">criticality safety</code>, <code className="font-mono">decommissioning engineer</code>, <code className="font-mono">health physicist</code>, <code className="font-mono">nuclear materials</code>. The federal job market is keyword-led; agency-scoping will follow once we ship a verified department code picker.</> },
    google_jobs:     { placeholder: "Search query (e.g. 'criticality safety engineer')",     hint: <>Google Jobs panel via SerpAPI — aggregates Indeed, LinkedIn, Glassdoor, ZipRecruiter and direct careers pages with Google's own de-dup. Best for niche queries: <code className="font-mono">criticality safety engineer</code>, <code className="font-mono">decommissioning engineer Hanford</code>, <code className="font-mono">health physicist clearance</code>. Include a location in the query to narrow geographically.</> },
    jooble:          { placeholder: "Search query (e.g. 'nuclear engineer remote')",         hint: <>Global aggregator via <code className="font-mono text-foreground/70">jooble.org</code>. Higher recall than Google Jobs but noisier — good for casting a wide net on broad titles. Apply links bounce through Jooble's redirect to the original posting. Try <code className="font-mono">radiological control technician</code> or <code className="font-mono">D&amp;D project manager</code>.</> },
    adzuna:          { placeholder: "keyword | location | country (e.g. 'decommissioning engineer | Aiken, SC')", hint: <>Adzuna aggregator via <code className="font-mono text-foreground/70">api.adzuna.com</code>. Pipe-separated <code className="font-mono">keyword | location | country</code> — country defaults to <code className="font-mono">us</code> (also <code>gb</code>, <code>au</code>, <code>ca</code>, etc.). Pulls up to 50 results per call. Try <code className="font-mono">criticality safety | Oak Ridge, TN</code> or <code className="font-mono">nuclear decommissioning | | gb</code> for UK-only.</> },
  };
  const meta = SOURCE_META[source];

  return (
    <div className="space-y-5">
      {/* Featured partner — manually curated, public to all visitors */}
      <FeaturedPartnerBFS isAdmin={!!session?.isAdmin} onChange={reload} />
      <FeaturedPartnerNLS />
      <FeaturedPartnerBrownAI isAdmin={!!session?.isAdmin} onChange={reload} />

      {/* Aggregator card — operator-only. The aggregate POST hits external
          partner ATS APIs on Kojie's IP, so visitors see only the read view
          of the cached results below. Hiding (rather than disabling) avoids
          a "Pull → 403" loop where curious visitors keep trying. */}
      {session?.isAdmin && (
        <div className="rounded-xl border border-border bg-card p-5">
          <div className="text-[11px] font-mono uppercase tracking-wider text-gold mb-3">
            Pull from a public board
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <Select value={source} onValueChange={(v) => { setSource(v as Source); setMsg(null); }}>
              <SelectTrigger className="w-[200px]">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="greenhouse">Greenhouse</SelectItem>
                <SelectItem value="lever">Lever</SelectItem>
                <SelectItem value="workable">Workable</SelectItem>
                <SelectItem value="smartrecruiters">SmartRecruiters</SelectItem>
                <SelectItem value="ashby">Ashby</SelectItem>
                <SelectItem value="workday">Workday</SelectItem>
                <SelectItem value="bamboohr">BambooHR</SelectItem>
                <SelectItem value="usajobs">USAJOBS (federal)</SelectItem>
                <SelectItem value="google_jobs">Google Jobs (SerpAPI)</SelectItem>
                <SelectItem value="jooble">Jooble</SelectItem>
                <SelectItem value="adzuna">Adzuna</SelectItem>
              </SelectContent>
            </Select>
            <Input
              placeholder={meta.placeholder}
              value={boardToken}
              onChange={(e) => setBoardToken(e.target.value)}
              onKeyDown={(e) => { if (e.key === "Enter" && boardToken.trim() && !loading) aggregate(); }}
              className="flex-1 min-w-[260px]"
            />
            <Button
              onClick={aggregate}
              disabled={loading || !boardToken.trim()}
              title={!boardToken.trim() ? `Enter a ${source} board token first` : `Pull jobs from ${source}`}
              className="gap-1.5"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${loading ? "animate-spin" : ""}`} />
              {loading ? `Pulling from ${source}…` : `Pull from ${source.charAt(0).toUpperCase() + source.slice(1)}`}
            </Button>
          </div>
          <div className="text-[11px] text-muted-foreground mt-2.5 leading-relaxed">{meta.hint}</div>
          {msg && (
            <div className={`mt-3 text-xs font-mono ${msg.tone === "err" ? "text-destructive" : "text-primary"}`}>
              {msg.text}
            </div>
          )}
        </div>
      )}

      {/* Filter + location sort */}
      <div className="flex flex-wrap items-center gap-2">
        <Input
          placeholder="Filter by title, company, location…"
          value={filter}
          onChange={(e) => setFilter(e.target.value)}
          className="flex-1 min-w-[240px]"
        />
        <Select value={locationFilter} onValueChange={setLocationFilter}>
          <SelectTrigger className="w-[240px]" title="Sort matching jobs to the top">
            <SelectValue placeholder="Sort by location" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="__all">All locations</SelectItem>
            {locationOptions.map((loc) => (
              <SelectItem key={loc} value={loc}>{loc}</SelectItem>
            ))}
          </SelectContent>
        </Select>
        {/* Sort selector — "default" is the fetched/featured order; "pay"
            ranks by salaryRankValue desc; "w" ranks by Gilbert W against
            the visitor's resume (shown only when a resume is on file). */}
        <Select value={sortBy} onValueChange={(v) => setSortBy(v as typeof sortBy)}>
          <SelectTrigger className="w-[200px]" title="Sort the board">
            <SelectValue placeholder="Sort" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="default">Most recent</SelectItem>
            <SelectItem value="pay">Highest pay</SelectItem>
            {parsedResume && (
              <SelectItem value="w">Best fit (W against my resume)</SelectItem>
            )}
          </SelectContent>
        </Select>
      </div>

      {/* No-resume callout — surfaces the W-score capability for visitors
          who haven't uploaded yet. Suppressed once a resume is on file so
          the row doesn't keep nagging returning candidates. */}
      {!parsedResume && (
        <div className="rounded-lg border border-dashed border-gold/40 bg-gold/[0.04] px-3 py-2 flex items-center gap-2 text-xs">
          <Sparkles className="w-3.5 h-3.5 text-gold shrink-0" />
          <span className="text-muted-foreground">
            Upload a resume on the{" "}
            <Link href="/match" className="text-gold hover:underline">match page</Link>
            {" "}to see your <span className="font-mono text-gold">W = A/B</span> score on every card —
            and sort the board by best fit.
          </span>
        </div>
      )}

      {/* Clearance facet chips — buyer-language filter for the cleared /
          nuclear staffing buyer (D&Z, BHI, ManTech, CACI, CNS, BEA, HMIS).
          Inferred from posting text; "Any" clears the facet. */}
      <div role="group" aria-label="Filter by clearance tier" className="flex flex-wrap items-center gap-2">
        <span className="text-[10.5px] font-mono uppercase tracking-wider text-muted-foreground mr-1">
          Clearance:
        </span>
        <button
          type="button"
          aria-pressed={clearanceFilter === null}
          onClick={() => setClearanceFilter(null)}
          className={`text-xs rounded-full border px-3 py-1 transition-colors ${
            clearanceFilter === null
              ? "border-primary/60 bg-primary/15 text-primary"
              : "border-border bg-card text-muted-foreground hover:bg-muted hover:text-foreground hover:border-primary/40"
          }`}
          title="Show postings at every clearance tier"
        >
          Any
        </button>
        {CLEARANCE_OPTIONS.map((c) => {
          const active = clearanceFilter === c.id;
          return (
            <button
              key={c.id}
              type="button"
              aria-pressed={active}
              onClick={() => setClearanceFilter(active ? null : c.id)}
              className={`text-xs rounded-full border px-3 py-1 transition-colors ${
                active
                  ? "border-gold/60 bg-gold/15 text-gold"
                  : "border-border bg-card text-muted-foreground hover:bg-muted hover:text-foreground hover:border-gold/40"
              }`}
              title={c.full}
            >
              {c.chip}
            </button>
          );
        })}
      </div>

      {/* Job list */}
      <div className="grid gap-2.5">
        {filtered.length === 0 && (
          <div className="py-12 px-6 text-center text-sm text-muted-foreground rounded-xl border border-dashed border-border bg-card/30">
            No jobs yet. Pull from a board above or post your own under "My Postings".
          </div>
        )}
        {filtered.map((j: any) => (
          <div
            key={`${j._kind}-${j.id}`}
            className="rounded-xl border border-border bg-card hover:border-primary/40 transition-colors p-4 flex gap-3 items-start"
          >
            <span className={`shrink-0 mt-0.5 px-2 py-0.5 rounded text-[9.5px] font-mono tracking-widest border ${
              j._kind === "own"
                ? "bg-gold/10 text-gold border-gold/40"
                : "bg-primary/10 text-primary border-primary/40"
            }`}>
              {j._kind === "own"
                ? "OURS"
                : (String(j.source ?? "").toLowerCase() === "partner-bfs" ? "BFS" : (j.source || "EXT").toUpperCase())}
            </span>
            <div className="flex-1 min-w-0">
              <div className="flex justify-between items-baseline gap-3">
                <div className="font-medium text-sm truncate">{j.title}</div>
                {/* Apply CTA — branches by kind:
                    own  → in-app Apply Now (reuses stored resume or opens
                           inline file picker if there isn't one yet).
                    agg  → existing external apply link, unchanged. */}
                {j._kind === "own" ? (() => {
                  const st: ApplyState = applyState[j.id] ?? { status: "idle" };
                  if (st.status === "applied") {
                    return (
                      <span className="shrink-0 text-[11.5px] text-emerald-400 inline-flex items-center gap-1" title={st.emailed ? "Recruiter notified by email" : "Application recorded — recruiter will be notified shortly"}>
                        <CheckCircle2 className="w-3 h-3" />
                        {st.already ? "Already applied" : "Applied"}
                      </span>
                    );
                  }
                  const busy = st.status === "uploading" || st.status === "applying";
                  const label = st.status === "uploading" ? "Uploading…"
                    : st.status === "applying" ? "Applying…"
                    : myResume ? "Apply with my resume" : "Apply with resume";
                  // Hidden per-card file input — only relevant when no
                  // resume is on file. Reusing the input id keeps DOM
                  // local and avoids tab-key surprises.
                  const inputId = `apply-resume-${j.id}`;
                  return (
                    <span className="shrink-0 inline-flex items-center gap-2">
                      <input
                        id={inputId} type="file" accept=".pdf,.doc,.docx,.md,.txt"
                        style={{ display: "none" }}
                        onChange={(e) => {
                          const f = e.target.files?.[0]; e.currentTarget.value = "";
                          if (f) void applyToOwnJob(j.id, f);
                        }}
                      />
                      <button
                        onClick={() => {
                          if (busy) return;
                          if (myResume) void applyToOwnJob(j.id);
                          else document.getElementById(inputId)?.click();
                        }}
                        disabled={busy}
                        className="text-[11.5px] inline-flex items-center gap-1 rounded-md border border-primary/60 text-primary hover:bg-primary/10 px-2 py-1 disabled:opacity-50 disabled:cursor-wait transition-colors"
                        title={myResume
                          ? `Submit ${myResume.filename} to this posting. The recruiter is notified by email.`
                          : "Choose a PDF/DOCX resume — we'll upload it, save it for next time, and submit your application."}
                      >
                        {busy ? <Loader2 className="w-3 h-3 animate-spin" /> : <Upload className="w-3 h-3" />}
                        {label}
                      </button>
                    </span>
                  );
                })() : (j.applyUrl && (
                  <a
                    href={j.applyUrl} target="_blank" rel="noreferrer"
                    className="shrink-0 text-[11.5px] text-primary hover:underline inline-flex items-center gap-1"
                  >
                    Apply <ExternalLink className="w-3 h-3" />
                  </a>
                ))}
              </div>
              <div className="text-xs text-muted-foreground mt-0.5">
                {[j.companyName, j.department, j.location, j.workType].filter(Boolean).join(" · ")}
              </div>
              {/* Compensation + W-score chip row — only renders when at
                  least one chip exists, so the card stays compact for the
                  Greenhouse/Lever rows where neither is known. */}
              {(() => {
                const sal = formatSalary(j);
                const w = wMap.get(`${j._kind}-${j.id}`);
                if (!sal && !w) return null;
                return (
                  <div className="mt-1.5 flex flex-wrap items-center gap-1.5">
                    {sal && (
                      <span
                        className="text-[10.5px] font-mono px-1.5 py-0.5 rounded bg-emerald-500/10 text-emerald-300 border border-emerald-500/30"
                        title={`Reported salary range from ${String(j.source ?? "upstream").toUpperCase()}${j.salaryPeriod === "hour" ? " · hourly rate" : ""}`}
                      >
                        {sal}
                      </span>
                    )}
                    {w && (() => {
                      const key = `${j._kind}-${j.id}`;
                      const isBest = key === bestMatchKey;
                      return (
                        <span
                          className="text-[10.5px] font-mono px-1.5 py-0.5 rounded bg-gold/10 text-gold border border-gold/40"
                          title={`Gilbert worthy-performance: W = A/B = ${w.W.toFixed(2)}. Matched tokens: ${w.matched.join(", ") || "(none)"}. ${isBest ? "Highest W among the " : "Ranked against the "}${filtered.length} currently-visible postings${isBest ? "." : ` — top ${w.pct}%.`}`}
                        >
                          W = {w.W.toFixed(2)}
                          {filtered.length > 4 && (
                            <span className="opacity-75">
                              {" · "}{isBest ? "Best match" : `top ${w.pct}%`}
                            </span>
                          )}
                        </span>
                      );
                    })()}
                  </div>
                );
              })()}
              {/* Per-card apply error/feedback. Only renders when there's
                  something to say so the layout stays compact when idle. */}
              {j._kind === "own" && applyState[j.id]?.status === "error" && (
                <div className="mt-1 text-[11px] text-rose-400" role="alert">
                  {(applyState[j.id] as Extract<ApplyState, { status: "error" }>).message}
                </div>
              )}
              <div className="mt-2 flex flex-wrap gap-2 items-center">
                <button
                  onClick={() => onFindPeople(j)}
                  title={`Open Lead Finder pre-loaded with ${j.companyName || j.boardToken || "this company"} (sign-in required)`}
                  className="inline-flex items-center gap-1 text-[11px] text-muted-foreground border border-border rounded-md px-2 py-0.5 hover:border-primary/60 hover:text-primary transition-colors"
                >
                  <Search className="w-2.5 h-2.5" /> Find people @ {j.companyName || j.boardToken || "company"}
                </button>
                {session?.isAdmin && j._kind !== "own" && (
                  <button
                    onClick={() => setCloneSource(j)}
                    title="Clone this posting and rewrite it with our W=A/B algorithm to attract better candidates"
                    className="inline-flex items-center gap-1 text-[11px] text-gold/80 border border-gold/40 rounded-md px-2 py-0.5 hover:border-gold hover:text-gold hover:bg-gold/5 transition-colors"
                  >
                    <Wand2 className="w-2.5 h-2.5" /> Clone &amp; revise
                  </button>
                )}
                {j._kind === "agg" && (() => {
                  const isSaved = savedSet.has(j.id);
                  const busy = savedBusy.has(j.id);
                  return (
                    <button
                      onClick={() => toggleSaved(j.id)}
                      disabled={busy}
                      title={isSaved ? "Remove from Saved" : "Bookmark this posting for the Saved tab"}
                      className={`inline-flex items-center gap-1 text-[11px] border rounded-md px-2 py-0.5 transition-colors disabled:opacity-50 ${
                        isSaved
                          ? "border-primary/60 text-primary bg-primary/5 hover:bg-primary/10"
                          : "border-border text-muted-foreground hover:border-primary/60 hover:text-primary"
                      }`}
                    >
                      {busy ? <Loader2 className="w-2.5 h-2.5 animate-spin" /> : (isSaved ? <BookmarkCheck className="w-2.5 h-2.5" /> : <Bookmark className="w-2.5 h-2.5" />)}
                      {isSaved ? "Saved" : "Save"}
                    </button>
                  );
                })()}
                {j._kind === "own" && myResume && applyState[j.id]?.status !== "applied" && (
                  <span className="inline-flex items-center gap-1 text-[10.5px] text-muted-foreground" title={`Uploaded ${new Date(myResume.updatedAt).toLocaleDateString()} — used for one-click apply.`}>
                    <FileText className="w-2.5 h-2.5" /> {myResume.filename}
                  </span>
                )}
              </div>
            </div>
          </div>
        ))}
      </div>

      <CloneReviseDialog
        source={cloneSource}
        onClose={() => setCloneSource(null)}
        onApply={(proposal) => {
          // Hand off to MyPostingsTab via sessionStorage. The same bridge
          // pattern the find-people flow uses (line ~238) — survives the
          // tab swap and is cleared by the consumer on mount.
          try { sessionStorage.setItem("kojie:clonedProposal", JSON.stringify(proposal)); } catch {}
          setCloneSource(null);
          onSwitchToPostings();
        }}
      />
    </div>
  );
}

// ── MY POSTINGS TAB ────────────────────────────────────────────────────────
function MyPostingsTab() {
  const [jobs, setJobs] = useState<any[]>([]);
  const [showForm, setShowForm] = useState(false);
  const initForm = {
    title: "", department: "", location: "", workType: "remote",
    employmentType: "full-time", description: "", requirements: "",
    compensationMin: "", compensationMax: "", status: "open", applyUrl: "",
  };
  const [form, setForm] = useState(initForm);

  // Recruiter inbox: applications received on jobs I've posted, grouped
  // by jobId for the per-card expand UI. One round-trip on mount + on
  // every job-list reload (cheap; capped at 500 server-side and these
  // owners aren't running Indeed-scale traffic). Failure is silent — an
  // empty inbox shouldn't block the rest of the tab from working.
  const [appsByJob, setAppsByJob] = useState<Record<number, ReceivedApplication[]>>({});
  const [expandedJob, setExpandedJob] = useState<Record<number, boolean>>({});
  const [selectedApp, setSelectedApp] = useState<ReceivedApplication | null>(null);

  const reloadApps = () => listReceivedApplications()
    .then(({ applications }) => {
      const byJob: Record<number, ReceivedApplication[]> = {};
      for (const a of applications) (byJob[a.jobId] ||= []).push(a);
      setAppsByJob(byJob);
    })
    .catch(() => {}); // silent — recruiter sees zero counts, no scary banner

  const reload = () => {
    fetch(`${API_BASE}/api/recruiting/jobs?mine=1`, { headers: apiHeaders() })
      .then((r) => r.json())
      .then((d) => setJobs(Array.isArray(d) ? d : []))
      .catch(() => {});
    reloadApps();
  };
  useEffect(() => { reload(); }, []);

  // Clone & Revise handoff: if JobBoardTab stashed a revised proposal in
  // sessionStorage before switching us in, drain it on mount and prefill
  // the form. Same pattern as the Find-people bridge — sessionStorage
  // survives the tab swap and we clear after consuming so a manual tab
  // switch doesn't re-trigger.
  useEffect(() => {
    try {
      const raw = sessionStorage.getItem("kojie:clonedProposal");
      if (!raw) return;
      sessionStorage.removeItem("kojie:clonedProposal");
      const p = JSON.parse(raw) as PostingProposal;
      if (p && typeof p.title === "string") applyProposal(p);
    } catch {}
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const submit = async () => {
    if (!form.title.trim()) return alert("Title is required");
    const payload: any = { ...form };
    if (payload.compensationMin) payload.compensationMin = Number(payload.compensationMin);
    else delete payload.compensationMin;
    if (payload.compensationMax) payload.compensationMax = Number(payload.compensationMax);
    else delete payload.compensationMax;
    Object.keys(payload).forEach((k) => { if (payload[k] === "") delete payload[k]; });

    const r = await fetch(`${API_BASE}/api/recruiting/jobs`, {
      method: "POST", headers: apiHeaders(),
      body: JSON.stringify(payload),
    });
    if (!r.ok) {
      const j = await r.json().catch(() => ({} as any));
      return alert(`Error: ${j.error || j.message || `HTTP ${r.status}`}`);
    }
    setShowForm(false); setForm(initForm); reload();
    alert("Posting submitted! It will appear on the public board after an admin approves it.");
  };

  // Bridge state — which launcher dialog is open, and which proposal (if
  // any) is in flight. Closing a launcher just nulls the state; applying a
  // proposal fills the form, opens the editor, and lets the operator
  // review every field before Create.
  const [launcher, setLauncher] = useState<null | "scout" | "ai" | "upload">(null);
  const applyProposal = (p: PostingProposal) => {
    setForm({
      title: p.title ?? "",
      department: p.department ?? "",
      location: p.location ?? "",
      workType: p.workType ?? "remote",
      employmentType: p.employmentType ?? "full-time",
      description: p.description ?? "",
      requirements: p.requirements ?? "",
      compensationMin: p.compensationMin ? String(p.compensationMin) : "",
      compensationMax: p.compensationMax ? String(p.compensationMax) : "",
      status: "draft", // pre-filled drafts START as draft so operator promotes only after review
      applyUrl: p.applyUrl ?? "",
    });
    setLauncher(null);
    setShowForm(true);
  };

  return (
    <div className="space-y-4">
      {!showForm ? (
        <div className="flex flex-wrap items-center justify-end gap-2">
          <span className="text-xs text-muted-foreground mr-auto">Start a posting from:</span>
          <Button variant="outline" size="sm" onClick={() => setLauncher("scout")} className="gap-1.5">
            <Briefcase className="w-3.5 h-3.5" /> From scout
          </Button>
          <Button variant="outline" size="sm" onClick={() => setLauncher("ai")} className="gap-1.5">
            <Sparkles className="w-3.5 h-3.5" /> Draft with AI
          </Button>
          <Button variant="outline" size="sm" onClick={() => setLauncher("upload")} className="gap-1.5">
            <Upload className="w-3.5 h-3.5" /> Upload JD
          </Button>
          <Button onClick={() => { setForm(initForm); setShowForm(true); }} className="gap-1.5">
            <Plus className="w-3.5 h-3.5" /> Blank form
          </Button>
        </div>
      ) : (
        <div className="flex justify-end">
          <Button variant="outline" onClick={() => { setShowForm(false); setForm(initForm); }} className="gap-1.5">
            Cancel
          </Button>
        </div>
      )}

      <FromScoutDialog
        open={launcher === "scout"}
        onClose={() => setLauncher(null)}
        onPick={applyProposal}
      />
      <AiDraftDialog
        open={launcher === "ai"}
        onClose={() => setLauncher(null)}
        onApply={applyProposal}
      />
      <UploadJdDialog
        open={launcher === "upload"}
        onClose={() => setLauncher(null)}
        onApply={applyProposal}
      />

      {showForm && (
        <div className="rounded-xl border border-border bg-card p-5 grid gap-3">
          <Input placeholder="Job title *" value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} />
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            <Input placeholder="Department" value={form.department} onChange={(e) => setForm({ ...form, department: e.target.value })} />
            <Input placeholder="Location" value={form.location} onChange={(e) => setForm({ ...form, location: e.target.value })} />
          </div>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
            <Select value={form.workType} onValueChange={(v) => setForm({ ...form, workType: v })}>
              <SelectTrigger><SelectValue placeholder="Work type" /></SelectTrigger>
              <SelectContent>
                <SelectItem value="remote">Remote</SelectItem>
                <SelectItem value="hybrid">Hybrid</SelectItem>
                <SelectItem value="onsite">On-site</SelectItem>
              </SelectContent>
            </Select>
            <Select value={form.employmentType} onValueChange={(v) => setForm({ ...form, employmentType: v })}>
              <SelectTrigger><SelectValue placeholder="Employment" /></SelectTrigger>
              <SelectContent>
                <SelectItem value="full-time">Full-time</SelectItem>
                <SelectItem value="contract">Contract</SelectItem>
                <SelectItem value="part-time">Part-time</SelectItem>
              </SelectContent>
            </Select>
            <Select value={form.status} onValueChange={(v) => setForm({ ...form, status: v })}>
              <SelectTrigger><SelectValue placeholder="Status" /></SelectTrigger>
              <SelectContent>
                <SelectItem value="draft">Draft</SelectItem>
                <SelectItem value="open">Open</SelectItem>
                <SelectItem value="closed">Closed</SelectItem>
              </SelectContent>
            </Select>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            <Input placeholder="Comp min ($)" value={form.compensationMin} onChange={(e) => setForm({ ...form, compensationMin: e.target.value })} />
            <Input placeholder="Comp max ($)" value={form.compensationMax} onChange={(e) => setForm({ ...form, compensationMax: e.target.value })} />
          </div>
          <Input placeholder="Apply URL (optional)" value={form.applyUrl} onChange={(e) => setForm({ ...form, applyUrl: e.target.value })} />
          <Textarea placeholder="Description" value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} className="min-h-[80px]" />
          <Textarea placeholder="Requirements" value={form.requirements} onChange={(e) => setForm({ ...form, requirements: e.target.value })} className="min-h-[60px]" />
          <Button onClick={submit}>Create posting</Button>
        </div>
      )}

      <div className="grid gap-2.5">
        {jobs.length === 0 && (
          <div className="py-12 px-6 text-center text-sm text-muted-foreground rounded-xl border border-dashed border-border bg-card/30">
            No postings yet. Click "New posting" above.
          </div>
        )}
        {jobs.map((j: any) => {
          const m = j.moderationStatus || "pending";
          const modCls = m === "approved"
            ? "bg-primary/10 text-primary border-primary/40"
            : m === "rejected"
              ? "bg-destructive/10 text-destructive border-destructive/40"
              : "bg-gold/10 text-gold border-gold/40";
          const statusCls = j.status === "open"
            ? "bg-primary/10 text-primary border-primary/40"
            : "bg-muted text-muted-foreground border-border";
          return (
            <div key={j.id} className="rounded-xl border border-border bg-card p-4">
              <div className="flex justify-between items-baseline gap-3">
                <div className="font-medium text-sm truncate">{j.title}</div>
                <div className="flex gap-1.5 shrink-0">
                  <span
                    title={m === "pending" ? "Awaiting admin approval before it appears on the public board" : undefined}
                    className={`text-[10px] font-mono tracking-widest px-2 py-0.5 rounded border ${modCls}`}
                  >
                    {m.toUpperCase()}
                  </span>
                  <span className={`text-[10px] font-mono tracking-widest px-2 py-0.5 rounded border ${statusCls}`}>
                    {j.status?.toUpperCase()}
                  </span>
                </div>
              </div>
              <div className="text-xs text-muted-foreground mt-1">
                {[j.department, j.location, j.workType, j.employmentType].filter(Boolean).join(" · ")}
              </div>
              {j.description && (
                <div className="text-xs text-muted-foreground/80 mt-2 leading-relaxed">
                  {j.description.slice(0, 200)}{j.description.length > 200 ? "…" : ""}
                </div>
              )}
              {/* Inbox row — applications candidates submitted on this
                  posting via /jobs board. Always rendered (even at zero)
                  so recruiters know the feature exists; the count
                  doubles as confirmation the apply pipeline works
                  end-to-end. Clicking expands an inline list; clicking
                  a candidate opens a snapshot dialog. */}
              {(() => {
                const list = appsByJob[j.id] ?? [];
                const expanded = !!expandedJob[j.id];
                const hasAny = list.length > 0;
                return (
                  <div className="mt-3 pt-3 border-t border-border/60">
                    <button
                      type="button"
                      disabled={!hasAny}
                      onClick={() => setExpandedJob((s) => ({ ...s, [j.id]: !s[j.id] }))}
                      className={`w-full flex items-center justify-between text-[11.5px] ${hasAny ? "text-foreground hover:text-primary" : "text-muted-foreground/60 cursor-default"} transition-colors`}
                      title={hasAny ? "Show candidates who applied to this posting" : "No applications yet — share the /jobs link with candidates"}
                    >
                      <span className="inline-flex items-center gap-1.5">
                        <Inbox className="w-3 h-3" />
                        {list.length === 0 ? "No applications yet" : `${list.length} application${list.length === 1 ? "" : "s"}`}
                      </span>
                      {hasAny && (expanded ? <ChevronDown className="w-3 h-3" /> : <ChevronRight className="w-3 h-3" />)}
                    </button>
                    {expanded && hasAny && (
                      <div className="mt-2 space-y-1">
                        {list.map((a) => (
                          <button
                            key={a.appId}
                            type="button"
                            onClick={() => setSelectedApp(a)}
                            className="w-full text-left rounded-md border border-border/70 bg-card/40 hover:border-primary/50 hover:bg-card/70 px-2.5 py-1.5 transition-colors"
                          >
                            <div className="flex items-baseline justify-between gap-2">
                              <div className="text-xs font-medium truncate">
                                {a.candidateName || a.candidateEmail || "(no name extracted)"}
                              </div>
                              <div className="shrink-0 text-[10px] text-muted-foreground">
                                {new Date(a.appCreatedAt).toLocaleDateString()}
                              </div>
                            </div>
                            <div className="flex items-center gap-2 mt-0.5 text-[10.5px] text-muted-foreground">
                              {a.candidateEmail && <span className="inline-flex items-center gap-1 truncate"><Mail className="w-2.5 h-2.5 shrink-0" />{a.candidateEmail}</span>}
                              <span className="inline-flex items-center gap-1 truncate"><FileText className="w-2.5 h-2.5 shrink-0" />{a.resumeFilename}</span>
                              {a.appStatus === "emailed" && <span className="text-primary inline-flex items-center gap-1"><CheckCircle2 className="w-2.5 h-2.5" />emailed</span>}
                              {a.appStatus === "queued" && <span className="text-gold">queued</span>}
                              {a.appStatus === "failed" && <span className="text-destructive inline-flex items-center gap-1"><AlertCircle className="w-2.5 h-2.5" />email failed</span>}
                            </div>
                          </button>
                        ))}
                      </div>
                    )}
                  </div>
                );
              })()}
            </div>
          );
        })}
      </div>

      {/* Candidate snapshot dialog — read-only view of the data we
          captured at submit time. No actions yet (advance to pipeline,
          archive, etc.) — that's the next iteration. */}
      <Dialog open={!!selectedApp} onOpenChange={(v) => { if (!v) setSelectedApp(null); }}>
        <DialogContent className="max-w-lg">
          {selectedApp && (
            <>
              <DialogHeader>
                <DialogTitle className="flex items-center gap-2">
                  <Inbox className="w-4 h-4" />
                  {selectedApp.candidateName || selectedApp.candidateEmail || "Candidate application"}
                </DialogTitle>
                <DialogDescription>
                  Applied to <span className="text-foreground">{selectedApp.jobTitle}</span>
                  {selectedApp.jobLocation ? ` · ${selectedApp.jobLocation}` : ""}
                  {" · "}{new Date(selectedApp.appCreatedAt).toLocaleString()}
                </DialogDescription>
              </DialogHeader>
              <div className="space-y-2.5 text-sm">
                <div className="grid grid-cols-[80px_1fr] gap-2 text-xs">
                  <div className="text-muted-foreground">Name</div>
                  <div>{selectedApp.candidateName || <span className="text-muted-foreground/60">(not extracted from resume)</span>}</div>
                  <div className="text-muted-foreground">Email</div>
                  <div>
                    {selectedApp.candidateEmail ? (
                      <a href={`mailto:${selectedApp.candidateEmail}?subject=${encodeURIComponent("Re: " + selectedApp.jobTitle)}`} className="text-primary hover:underline">
                        {selectedApp.candidateEmail}
                      </a>
                    ) : <span className="text-muted-foreground/60">(not extracted)</span>}
                  </div>
                  <div className="text-muted-foreground">Resume</div>
                  <div>{selectedApp.resumeFilename}</div>
                  {selectedApp.fitScore != null && (
                    <>
                      <div className="text-muted-foreground">Fit</div>
                      <div>{selectedApp.fitScore}%</div>
                    </>
                  )}
                  <div className="text-muted-foreground">Status</div>
                  <div className="capitalize">{selectedApp.appStatus}</div>
                </div>
                {selectedApp.notes && (
                  <div>
                    <div className="text-xs text-muted-foreground mb-1">Candidate note</div>
                    <div className="text-xs rounded-md border border-border bg-muted/40 p-2 whitespace-pre-wrap">{selectedApp.notes}</div>
                  </div>
                )}
                {selectedApp.appStatus === "failed" && selectedApp.emailError && (
                  <div className="text-xs rounded-md border border-destructive/40 bg-destructive/10 text-destructive p-2">
                    Email delivery failed: {selectedApp.emailError}
                  </div>
                )}
                {selectedApp.appStatus === "emailed" && (
                  <div className="text-[11px] text-muted-foreground">
                    A submission email was sent to your recruiter inbox with the full resume context.
                  </div>
                )}
              </div>
            </>
          )}
        </DialogContent>
      </Dialog>
    </div>
  );
}

// ─────────────────────────────────────────────────────────────────────────────
//  Launcher dialogs — three ways to start a posting without typing 11 fields.
//  All three converge on the same `PostingProposal` shape so the parent's
//  applyProposal() mapping is identical across launchers.
// ─────────────────────────────────────────────────────────────────────────────

// From scout: pick an existing scout sequence; roleTitle → title,
// brief → description, requirements → requirements. No LLM call — direct
// 1:1 mapping. The operator still reviews + edits before Create.
function FromScoutDialog(props: {
  open: boolean; onClose: () => void; onPick: (p: PostingProposal) => void;
}) {
  const [scouts, setScouts] = useState<ScoutForPosting[]>([]);
  const [loading, setLoading] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [filter, setFilter] = useState("");
  useEffect(() => {
    if (!props.open) return;
    setLoading(true); setErr(null);
    listScoutsForPosting()
      .then(setScouts)
      .catch((e) => setErr(e instanceof Error ? e.message : String(e)))
      .finally(() => setLoading(false));
  }, [props.open]);

  const filtered = filter.trim()
    ? scouts.filter((s) =>
        (s.name + " " + s.roleTitle).toLowerCase().includes(filter.toLowerCase()))
    : scouts;

  const pick = (s: ScoutForPosting) => {
    props.onPick({
      title: s.roleTitle || s.name,
      description: s.brief,
      requirements: s.requirements ?? "",
      rationale: `Sourced from scout "${s.name}" (#${s.id}). Title, description, and requirements copied verbatim from the scout brief.`,
    });
  };

  return (
    <Dialog open={props.open} onOpenChange={(v) => { if (!v) props.onClose(); }}>
      <DialogContent className="max-w-2xl">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2"><Briefcase className="w-4 h-4" /> Start from a scout</DialogTitle>
          <DialogDescription>
            Pick a scout — its role, brief, and requirements fill the posting form. You can edit everything before Create.
          </DialogDescription>
        </DialogHeader>
        <Input placeholder="Filter scouts…" value={filter} onChange={(e) => setFilter(e.target.value)} />
        <div className="max-h-[400px] overflow-y-auto space-y-1.5 mt-2">
          {loading && <div className="py-8 text-center text-sm text-muted-foreground"><Loader2 className="w-4 h-4 inline animate-spin mr-2" />Loading scouts…</div>}
          {err && <div className="py-4 text-sm text-destructive">Error: {err}</div>}
          {!loading && !err && filtered.length === 0 && (
            <div className="py-8 text-center text-sm text-muted-foreground">
              {scouts.length === 0 ? "No scouts yet — create one in the Scouts tab first." : "No scouts match that filter."}
            </div>
          )}
          {filtered.map((s) => (
            <button
              key={s.id}
              onClick={() => pick(s)}
              className="w-full text-left rounded-lg border border-border bg-card hover:border-primary/50 hover:bg-card/80 p-3 transition-colors"
            >
              <div className="font-medium text-sm">{s.roleTitle || s.name}</div>
              {s.name && s.name !== s.roleTitle && (
                <div className="text-xs text-muted-foreground mt-0.5">{s.name}</div>
              )}
              {s.brief && (
                <div className="text-xs text-muted-foreground/80 mt-1.5 line-clamp-2">{s.brief.slice(0, 200)}</div>
              )}
            </button>
          ))}
        </div>
      </DialogContent>
    </Dialog>
  );
}

// Draft with AI: operator pastes/types a JD or seed; LLM extracts posting
// fields. Two-step: enter text → review proposal → "Use this".
function AiDraftDialog(props: {
  open: boolean; onClose: () => void; onApply: (p: PostingProposal) => void;
}) {
  const [text, setText] = useState("");
  const [label, setLabel] = useState("");
  const [proposal, setProposal] = useState<PostingProposal | null>(null);
  const [loading, setLoading] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  useEffect(() => { if (!props.open) { setText(""); setLabel(""); setProposal(null); setErr(null); } }, [props.open]);

  const run = async () => {
    if (text.trim().length < 120) { setErr("Paste at least 120 characters of JD text."); return; }
    setLoading(true); setErr(null);
    try {
      const r = await parsePostingFromText(text, label || undefined);
      setProposal(r.proposal);
    } catch (e) {
      setErr(e instanceof Error ? e.message : String(e));
    } finally { setLoading(false); }
  };

  return (
    <Dialog open={props.open} onOpenChange={(v) => { if (!v) props.onClose(); }}>
      <DialogContent className="max-w-2xl">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2"><Sparkles className="w-4 h-4" /> Draft posting with AI</DialogTitle>
          <DialogDescription>
            Paste a job description (or a rough seed — bullets, scope notes). The model maps it onto the 11 posting fields. You review everything before Create.
          </DialogDescription>
        </DialogHeader>

        {!proposal ? (
          <div className="space-y-3">
            <Input placeholder="Source label (optional — e.g. 'Hanford PCE rev3')" value={label} onChange={(e) => setLabel(e.target.value)} />
            <Textarea
              placeholder="Paste the JD or seed text here…"
              value={text}
              onChange={(e) => setText(e.target.value)}
              className="min-h-[260px] font-mono text-xs"
            />
            <div className="text-xs text-muted-foreground">{text.length.toLocaleString()} chars {text.length < 120 && "(need ≥120)"}</div>
            {err && <div className="text-xs text-destructive">Error: {err}</div>}
            <DialogFooter>
              <Button variant="outline" onClick={props.onClose}>Cancel</Button>
              <Button onClick={run} disabled={loading || text.trim().length < 120} className="gap-1.5">
                {loading ? <><Loader2 className="w-3.5 h-3.5 animate-spin" /> Parsing…</> : <><Sparkles className="w-3.5 h-3.5" /> Parse</>}
              </Button>
            </DialogFooter>
          </div>
        ) : (
          <ProposalReview proposal={proposal} onBack={() => setProposal(null)} onApply={() => props.onApply(proposal)} />
        )}
      </DialogContent>
    </Dialog>
  );
}

// Clone & Revise: take an aggregated posting we already pulled from a
// partner board and rewrite it for our cleared / nuclear buyer using the
// platform's Gilbert tone + W=A/B framing. Two-step: pick persona →
// review proposal → "Use this draft" (which hands off to MyPostingsTab
// via sessionStorage and switches tabs). Admin-only — gated upstream
// at the button. Source preview pinned at top so the operator can see
// exactly what's being rewritten.
function CloneReviseDialog(props: {
  source: any | null; onClose: () => void; onApply: (p: ClonedPostingProposal) => void;
}) {
  const [persona, setPersona] = useState("");
  const [proposal, setProposal] = useState<ClonedPostingProposal | null>(null);
  const [loading, setLoading] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  // Reset when the source changes (operator clicked a different card) or
  // when the dialog closes. Pinning to source.id means a re-open of the
  // same source preserves nothing — that's intentional: every rewrite is
  // a fresh act, not a draft state.
  useEffect(() => {
    setPersona(""); setProposal(null); setErr(null); setLoading(false);
  }, [props.source?.id]);

  const s = props.source;
  const sourceId = s ? Number(s.id) : 0;
  const sourceKind: "agg" = "agg"; // v1 — only agg rows expose this button.

  const run = async () => {
    if (!sourceId) return;
    setLoading(true); setErr(null);
    try {
      const r = await cloneAndRevisePosting({ sourceKind, sourceId, targetPersona: persona.trim() || undefined });
      setProposal(r.proposal);
    } catch (e) {
      setErr(e instanceof Error ? e.message : String(e));
    } finally { setLoading(false); }
  };

  return (
    <Dialog open={!!s} onOpenChange={(v) => { if (!v) props.onClose(); }}>
      <DialogContent className="max-w-2xl">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2"><Wand2 className="w-4 h-4 text-gold" /> Clone &amp; revise posting</DialogTitle>
          <DialogDescription>
            Rewrite this {s?.source || "external"} posting in our house tone, tightened around the signal tokens our W = A/B scorer rewards. You review the full draft before it fills the form; admin moderation remains the gate to the public board.
          </DialogDescription>
        </DialogHeader>

        {/* Source preview — always visible so the operator can compare the
            two during the rewrite. Truncated to keep the dialog scannable. */}
        {s && (
          <div className="rounded-md border border-border bg-muted/30 p-3 space-y-1">
            <div className="flex items-center gap-2 text-[10.5px] font-mono uppercase tracking-wider text-muted-foreground">
              <span className="text-gold/80">{s.source}</span>
              <span>·</span>
              <span>{s.companyName || s.boardToken || "—"}</span>
              {s.location && <><span>·</span><span>{s.location}</span></>}
            </div>
            <div className="text-sm font-medium">{s.title}</div>
            {s.description && (
              <div className="text-xs text-muted-foreground/90 line-clamp-3 whitespace-pre-wrap">
                {String(s.description).slice(0, 400)}{String(s.description).length > 400 && "…"}
              </div>
            )}
          </div>
        )}

        {!proposal ? (
          <div className="space-y-3">
            <div>
              <div className="text-xs text-muted-foreground mb-1.5">Target candidate persona <span className="opacity-60">(optional — what the ideal hire's resume would say)</span></div>
              <Textarea
                placeholder="e.g., Senior Criticality Safety Engineer with DOE-Q clearance and 7+ years on Hanford tank farms. NRRPT preferred. Comfortable with MCNP, MACCS2, USQ process."
                value={persona}
                onChange={(e) => setPersona(e.target.value)}
                className="min-h-[110px] text-xs"
                maxLength={1200}
              />
              <div className="text-[10.5px] text-muted-foreground mt-1">{persona.length} / 1200 chars · leave blank and the model will infer from the source body</div>
            </div>
            {err && <div className="text-xs text-destructive">Error: {err}</div>}
            <DialogFooter>
              <Button variant="outline" onClick={props.onClose}>Cancel</Button>
              <Button onClick={run} disabled={loading || !sourceId} className="gap-1.5">
                {loading ? <><Loader2 className="w-3.5 h-3.5 animate-spin" /> Rewriting…</> : <><Wand2 className="w-3.5 h-3.5" /> Generate revised JD</>}
              </Button>
            </DialogFooter>
          </div>
        ) : (
          <div className="space-y-3">
            {/* Rewrite metadata — what changed, what signal tokens this
                rewrite is built around. Distinct from the ProposalReview
                pane's field-by-field dump. */}
            <div className="rounded-md border border-gold/30 bg-gold/5 p-3 space-y-2">
              <div className="text-[10.5px] font-mono uppercase tracking-wider text-gold">Revision notes</div>
              <div className="text-xs text-foreground/90">{proposal.revisionNotes || "(no notes returned)"}</div>
              {proposal.signalTokens.length > 0 && (
                <>
                  <div className="text-[10.5px] font-mono uppercase tracking-wider text-gold pt-1">Signal tokens · W boosters</div>
                  <div className="flex flex-wrap gap-1.5">
                    {proposal.signalTokens.map((t) => (
                      <span key={t} className="text-[10.5px] font-mono rounded border border-gold/40 bg-gold/10 text-gold px-1.5 py-0.5">{t}</span>
                    ))}
                  </div>
                </>
              )}
            </div>
            <ProposalReview
              proposal={proposal}
              sourceNote={`Rewritten from ${proposal.sourceInfo.source} · ${proposal.sourceInfo.companyName || "—"} · "${proposal.sourceInfo.originalTitle.slice(0, 80)}"`}
              onBack={() => setProposal(null)}
              onApply={() => props.onApply(proposal)}
            />
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
}

// Upload JD: operator picks a PDF/DOCX/TXT; server extracts text then runs
// the same parser as AiDraftDialog. Same review step before apply.
function UploadJdDialog(props: {
  open: boolean; onClose: () => void; onApply: (p: PostingProposal) => void;
}) {
  const [file, setFile] = useState<File | null>(null);
  const [proposal, setProposal] = useState<PostingProposal | null>(null);
  const [extractedChars, setExtractedChars] = useState<number>(0);
  const [loading, setLoading] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  useEffect(() => { if (!props.open) { setFile(null); setProposal(null); setErr(null); setExtractedChars(0); } }, [props.open]);

  const run = async () => {
    if (!file) return;
    setLoading(true); setErr(null);
    try {
      const r = await parsePostingFromFile(file);
      setProposal(r.proposal);
      setExtractedChars(r.extractedChars);
    } catch (e) {
      setErr(e instanceof Error ? e.message : String(e));
    } finally { setLoading(false); }
  };

  return (
    <Dialog open={props.open} onOpenChange={(v) => { if (!v) props.onClose(); }}>
      <DialogContent className="max-w-2xl">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2"><Upload className="w-4 h-4" /> Upload JD document</DialogTitle>
          <DialogDescription>
            Upload a PDF, DOCX, or text file. Server extracts the text, the model maps it onto the posting fields. Max 20 MB. Scanned PDFs without a text layer will be rejected.
          </DialogDescription>
        </DialogHeader>

        {!proposal ? (
          <div className="space-y-3">
            <label className="block rounded-lg border border-dashed border-border bg-card/40 p-6 text-center cursor-pointer hover:border-primary/50 transition-colors">
              <input
                type="file"
                accept=".pdf,.docx,.txt,.md,application/pdf,application/vnd.openxmlformats-officedocument.wordprocessingml.document,text/plain"
                onChange={(e) => setFile(e.target.files?.[0] ?? null)}
                className="hidden"
              />
              <FileText className="w-6 h-6 mx-auto text-muted-foreground" />
              <div className="mt-2 text-sm">
                {file ? <span className="text-foreground">{file.name} <span className="text-muted-foreground">· {(file.size / 1024).toFixed(0)} KB</span></span> : <span className="text-muted-foreground">Click to select a file</span>}
              </div>
              <div className="text-xs text-muted-foreground/70 mt-1">PDF · DOCX · TXT · MD</div>
            </label>
            {err && <div className="text-xs text-destructive">Error: {err}</div>}
            <DialogFooter>
              <Button variant="outline" onClick={props.onClose}>Cancel</Button>
              <Button onClick={run} disabled={!file || loading} className="gap-1.5">
                {loading ? <><Loader2 className="w-3.5 h-3.5 animate-spin" /> Parsing…</> : <><Upload className="w-3.5 h-3.5" /> Extract & parse</>}
              </Button>
            </DialogFooter>
          </div>
        ) : (
          <ProposalReview
            proposal={proposal}
            sourceNote={extractedChars > 0 ? `Extracted ${extractedChars.toLocaleString()} chars from "${file?.name ?? "file"}"` : undefined}
            onBack={() => setProposal(null)}
            onApply={() => props.onApply(proposal)}
          />
        )}
      </DialogContent>
    </Dialog>
  );
}

// Shared review pane — preview the parsed proposal before it fills the form.
function ProposalReview(props: {
  proposal: PostingProposal; sourceNote?: string; onBack: () => void; onApply: () => void;
}) {
  const p = props.proposal;
  const Row = ({ label, value }: { label: string; value: string | number | undefined }) => (
    value === undefined || value === "" || value === null ? null : (
      <div className="grid grid-cols-[110px_1fr] gap-2 text-xs">
        <div className="text-muted-foreground">{label}</div>
        <div className="text-foreground break-words">{String(value)}</div>
      </div>
    )
  );
  return (
    <div className="space-y-3">
      <div className="rounded-lg border border-primary/30 bg-primary/5 p-3 space-y-1.5">
        <Row label="Title" value={p.title} />
        <Row label="Department" value={p.department} />
        <Row label="Location" value={p.location} />
        <Row label="Work type" value={p.workType} />
        <Row label="Employment" value={p.employmentType} />
        <Row label="Comp min" value={p.compensationMin ? `$${p.compensationMin.toLocaleString()}` : undefined} />
        <Row label="Comp max" value={p.compensationMax ? `$${p.compensationMax.toLocaleString()}` : undefined} />
        <Row label="Apply URL" value={p.applyUrl} />
      </div>
      <div>
        <div className="text-xs text-muted-foreground mb-1">Description ({p.description.length} chars)</div>
        <div className="rounded-lg border border-border bg-card p-3 text-xs whitespace-pre-wrap max-h-[180px] overflow-y-auto">
          {p.description}
        </div>
      </div>
      {p.requirements && (
        <div>
          <div className="text-xs text-muted-foreground mb-1">Requirements</div>
          <div className="rounded-lg border border-border bg-card p-3 text-xs whitespace-pre-wrap max-h-[120px] overflow-y-auto">
            {p.requirements}
          </div>
        </div>
      )}
      <div className="rounded-lg border border-border bg-muted/20 p-2.5 text-xs text-muted-foreground">
        <span className="font-medium text-foreground">How this was mapped:</span> {p.rationale}
        {props.sourceNote && <div className="mt-1 text-muted-foreground/80">{props.sourceNote}</div>}
      </div>
      <DialogFooter>
        <Button variant="outline" onClick={props.onBack}>Back</Button>
        <Button onClick={props.onApply} className="gap-1.5">
          <CheckCircle2 className="w-3.5 h-3.5" /> Use this draft
        </Button>
      </DialogFooter>
    </div>
  );
}

// ── CONTRACT LEADS TAB ─────────────────────────────────────────────────────
// USASpending.gov: federal contract awards filtered for decommissioning /
// remediation work. Each row = a recipient company that just won DOE money
// and is therefore actively staffing up. "Pull their jobs" opens a Google
// `<company> careers` search in a new tab — the user can then drop the
// careers URL back into the Job Board tab (Greenhouse/Lever/etc) to ingest
// open roles, or click "Find people" on any role they spot.
function ContractLeadsTab() {
  const [rows, setRows] = useState<any[]>([]);
  const [keyword, setKeyword] = useState("decommissioning");
  const [loading, setLoading] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [msg, setMsg] = useState<{ tone: "ok" | "err"; text: string } | null>(null);

  const load = async (kw?: string) => {
    setLoading(true);
    const q = (kw ?? keyword).trim();
    const url = `${API_BASE}/api/recruiting/contract-leads${q ? `?keyword=${encodeURIComponent(q)}` : ""}`;
    try {
      const r = await fetch(url, { headers: apiHeaders() });
      const d = await r.json().catch(() => null);
      if (!r.ok) {
        setRows([]);
        setMsg({ tone: "err", text: (d && d.error) ? String(d.error) : `Load failed (HTTP ${r.status}).` });
        return;
      }
      setRows(Array.isArray(d) ? d : []);
    } catch (e: any) {
      setRows([]);
      setMsg({ tone: "err", text: e?.message || "Load failed." });
    } finally {
      setLoading(false);
    }
  };
  useEffect(() => { load(); /* eslint-disable-next-line */ }, []);

  const refresh = async () => {
    setRefreshing(true);
    setMsg(null);
    try {
      const r = await fetch(`${API_BASE}/api/recruiting/contract-leads/fetch`, {
        method: "POST",
        headers: { "Content-Type": "application/json", ...apiHeaders() },
        body: JSON.stringify({ keyword: keyword.trim() || "decommissioning", monthsBack: 24 }),
      });
      const data = await r.json();
      if (!r.ok) throw new Error(data?.error || `HTTP ${r.status}`);
      setMsg({ tone: "ok", text: `Fetched ${data.fetched ?? 0}, saved ${data.upserted ?? 0}.` });
      load();
    } catch (e: any) {
      setMsg({ tone: "err", text: e?.message || "Refresh failed." });
    } finally {
      setRefreshing(false);
    }
  };

  const fmtUSD = (v: string | number | null | undefined) => {
    const n = typeof v === "string" ? Number(v) : (v ?? null);
    if (n == null || !Number.isFinite(n)) return "—";
    if (n >= 1e9) return `$${(n / 1e9).toFixed(2)}B`;
    if (n >= 1e6) return `$${(n / 1e6).toFixed(1)}M`;
    if (n >= 1e3) return `$${(n / 1e3).toFixed(0)}K`;
    return `$${n.toFixed(0)}`;
  };

  const pullJobs = (company: string) => {
    const url = `https://www.google.com/search?q=${encodeURIComponent(`${company} careers`)}`;
    window.open(url, "_blank", "noopener,noreferrer");
  };

  return (
    <div className="space-y-4">
      <div className="rounded-xl border border-border bg-card p-5">
        <div className="flex items-start gap-3 mb-4">
          <div className="shrink-0 w-9 h-9 rounded-lg bg-primary/10 flex items-center justify-center">
            <Sparkles className="w-4 h-4 text-primary" />
          </div>
          <div className="min-w-0">
            <div className="text-[11px] font-mono uppercase tracking-wider text-primary mb-1">
              Federal contract awards · USASpending.gov
            </div>
            <p className="text-sm text-muted-foreground leading-relaxed">
              Companies that just won DOE decommissioning / remediation contracts are actively
              staffing up. Click <span className="text-foreground font-medium">Pull their jobs</span> to
              open a Google careers search for that recipient in a new tab.
            </p>
          </div>
        </div>

        <div className="flex flex-wrap gap-2 items-end">
          <div className="flex-1 min-w-[200px]">
            <label className="text-[11px] font-mono uppercase tracking-wider text-muted-foreground mb-1.5 block">
              Keyword filter
            </label>
            <Input
              value={keyword}
              onChange={(e) => setKeyword(e.target.value)}
              placeholder="decommissioning"
              onKeyDown={(e) => { if (e.key === "Enter") load(); }}
            />
          </div>
          <Button variant="outline" onClick={() => load()} disabled={loading} className="gap-1.5">
            <Search className="w-3.5 h-3.5" /> Filter
          </Button>
          <Button onClick={refresh} disabled={refreshing} className="gap-1.5 bg-primary text-primary-foreground hover:bg-primary/90">
            {refreshing ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <RefreshCw className="w-3.5 h-3.5" />}
            Refresh from USASpending
          </Button>
        </div>

        {msg && (
          <div className={`mt-3 text-xs font-mono ${msg.tone === "ok" ? "text-primary" : "text-destructive"}`}>
            {msg.text}
          </div>
        )}
      </div>

      <div className="rounded-xl border border-border bg-card overflow-hidden">
        {loading ? (
          <div className="p-8 text-center text-sm text-muted-foreground">
            <Loader2 className="w-4 h-4 animate-spin inline mr-2" /> Loading leads…
          </div>
        ) : rows.length === 0 ? (
          <div className="p-8 text-center text-sm text-muted-foreground">
            No contract leads cached yet. Click <span className="text-foreground font-medium">Refresh from USASpending</span> to pull the latest awards.
          </div>
        ) : (
          <div className="divide-y divide-border">
            {rows.map((r) => (
              <div key={r.id} className="p-4 hover:bg-muted/20 transition-colors flex flex-wrap items-start gap-3">
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-baseline gap-2 mb-1">
                    <h4 className="font-display font-semibold text-base truncate">{r.recipientName || "Unknown recipient"}</h4>
                    <span className="text-[11px] font-mono px-1.5 py-0.5 rounded bg-gold/10 text-gold border border-gold/30">
                      {fmtUSD(r.awardAmount)}
                    </span>
                    {r.naicsCode && (
                      <span className="text-[11px] font-mono text-muted-foreground">NAICS {r.naicsCode}</span>
                    )}
                  </div>
                  <div className="text-xs text-muted-foreground mb-1 truncate">
                    {r.awardingAgency || "—"}
                    {r.awardingSubAgency && r.awardingSubAgency !== r.awardingAgency ? ` · ${r.awardingSubAgency}` : ""}
                    {r.actionDate ? ` · awarded ${new Date(r.actionDate).toLocaleDateString()}` : ""}
                  </div>
                  {r.description && (
                    <p className="text-xs text-foreground/80 leading-relaxed line-clamp-2">{r.description}</p>
                  )}
                </div>
                <div className="shrink-0 flex flex-col gap-1.5">
                  <Button
                    size="sm"
                    onClick={() => pullJobs(r.recipientName || "")}
                    disabled={!r.recipientName}
                    className="gap-1.5 bg-primary text-primary-foreground hover:bg-primary/90"
                  >
                    <ExternalLink className="w-3.5 h-3.5" /> Pull their jobs
                  </Button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}

// ── SAVED JOBS TAB ─────────────────────────────────────────────────────────
//
// Lists the current owner's bookmarked aggregated postings (verified email
// or guest:<X-Recruiting-Session>). Each row carries the same Apply link
// as the main board plus two saved-specific actions:
//   • Email me  — POST /recruiting/saved-jobs/:id/email (verified email only)
//   • Remove    — DELETE /recruiting/saved-jobs/:id
//
// Fetches lazily — only when the tab becomes active — so anonymous board
// visitors don't pay for the round-trip until they click the tab.
function SavedJobsTab({ active, onFindPeople }: { active: boolean; onFindPeople: (job: any) => void }) {
  const session = useSession();
  const [items, setItems] = useState<SavedAggJob[]>([]);
  const [loading, setLoading] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [busy, setBusy] = useState<Set<number>>(new Set());
  const [emailedFor, setEmailedFor] = useState<Set<number>>(new Set());
  const [msg, setMsg] = useState<{ tone: "ok" | "err"; text: string } | null>(null);

  const reload = async () => {
    setLoading(true); setErr(null);
    try {
      const r = await listSavedJobs();
      setItems(r.savedJobs);
    } catch (e: any) {
      setErr(e?.message ?? "Failed to load saved jobs.");
    } finally {
      setLoading(false);
    }
  };
  useEffect(() => { if (active) void reload(); }, [active]);

  const remove = async (aggJobId: number) => {
    setBusy((p) => { const n = new Set(p); n.add(aggJobId); return n; });
    try {
      await unsaveJob(aggJobId);
      setItems((p) => p.filter((j) => j.id !== aggJobId));
    } catch (e: any) {
      setMsg({ tone: "err", text: `Remove failed: ${e?.message ?? "unknown"}` });
    } finally {
      setBusy((p) => { const n = new Set(p); n.delete(aggJobId); return n; });
    }
  };

  const email = async (aggJobId: number) => {
    setBusy((p) => { const n = new Set(p); n.add(aggJobId); return n; });
    try {
      const r = await emailSavedJob(aggJobId);
      setEmailedFor((p) => { const n = new Set(p); n.add(aggJobId); return n; });
      setMsg({ tone: "ok", text: `Sent to ${r.sentTo}.` });
    } catch (e: any) {
      setMsg({ tone: "err", text: `Email failed: ${e?.message ?? "unknown"}` });
    } finally {
      setBusy((p) => { const n = new Set(p); n.delete(aggJobId); return n; });
    }
  };

  const hasVerifiedEmail = !!session?.email;

  return (
    <div className="space-y-4">
      <div className="rounded-xl border border-border bg-card/40 p-4">
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <div>
            <div className="text-sm font-medium">Saved postings</div>
            <p className="text-xs text-muted-foreground mt-0.5">
              Bookmarks survive across reloads in this browser. Sign in to keep them tied to your email and to receive per-job notification emails.
            </p>
          </div>
          <button
            onClick={() => void reload()}
            className="inline-flex items-center gap-1.5 text-[11px] text-muted-foreground hover:text-foreground border border-border rounded-md px-2 py-1"
          >
            <RefreshCw className={`w-3 h-3 ${loading ? "animate-spin" : ""}`} /> Refresh
          </button>
        </div>
      </div>

      {msg && (
        <div className={`text-xs rounded-md border px-3 py-2 ${
          msg.tone === "ok"
            ? "border-emerald-500/40 bg-emerald-500/10 text-emerald-300"
            : "border-rose-500/40 bg-rose-500/10 text-rose-300"
        }`}>{msg.text}</div>
      )}

      {err && (
        <div className="text-xs rounded-md border border-rose-500/40 bg-rose-500/10 text-rose-300 px-3 py-2">
          <AlertCircle className="inline w-3 h-3 mr-1" /> {err}
        </div>
      )}

      {!loading && items.length === 0 && !err && (
        <div className="py-12 px-6 text-center text-sm text-muted-foreground rounded-xl border border-dashed border-border bg-card/30">
          No saved postings yet. Click <span className="inline-flex items-center gap-1 mx-1"><Bookmark className="w-3 h-3" /> Save</span> on any Job Board card to bookmark it.
        </div>
      )}

      <div className="grid gap-2.5">
        {items.map((j) => {
          const meta = [j.companyName, j.department, j.location, j.workType].filter(Boolean).join(" · ");
          const isBusy = busy.has(j.id);
          const wasEmailed = emailedFor.has(j.id);
          return (
            <div
              key={j.savedId}
              className="rounded-xl border border-border bg-card hover:border-primary/40 transition-colors p-4 flex gap-3 items-start"
            >
              <span className="shrink-0 mt-0.5 px-2 py-0.5 rounded text-[9.5px] font-mono tracking-widest bg-primary/10 text-primary border border-primary/40">
                {String(j.source ?? "EXT").toUpperCase()}
              </span>
              <div className="flex-1 min-w-0">
                <div className="flex justify-between items-baseline gap-3">
                  <div className="font-medium text-sm truncate">{j.title}</div>
                  {j.applyUrl && (
                    <a
                      href={j.applyUrl} target="_blank" rel="noreferrer"
                      className="shrink-0 text-[11.5px] text-primary hover:underline inline-flex items-center gap-1"
                    >
                      Apply <ExternalLink className="w-3 h-3" />
                    </a>
                  )}
                </div>
                <div className="text-xs text-muted-foreground mt-0.5">{meta || "Open role"}</div>
                <div className="mt-1 text-[10.5px] text-muted-foreground/80">
                  Saved {new Date(j.savedAt).toLocaleDateString()}
                </div>
                <div className="mt-2 flex flex-wrap gap-2 items-center">
                  <button
                    onClick={() => onFindPeople(j)}
                    title={`Open Lead Finder pre-loaded with ${j.companyName || j.boardToken || "this company"} (sign-in required)`}
                    className="inline-flex items-center gap-1 text-[11px] text-muted-foreground border border-border rounded-md px-2 py-0.5 hover:border-primary/60 hover:text-primary transition-colors"
                  >
                    <Search className="w-2.5 h-2.5" /> Find people @ {j.companyName || j.boardToken || "company"}
                  </button>
                  <button
                    onClick={() => void email(j.id)}
                    disabled={isBusy || !hasVerifiedEmail}
                    title={hasVerifiedEmail
                      ? "Email this posting (title, comp, apply link, excerpt) to your inbox."
                      : "Sign in with a verified email to receive job notifications."}
                    className="inline-flex items-center gap-1 text-[11px] text-muted-foreground border border-border rounded-md px-2 py-0.5 hover:border-primary/60 hover:text-primary transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
                  >
                    {isBusy ? <Loader2 className="w-2.5 h-2.5 animate-spin" /> : (wasEmailed ? <CheckCircle2 className="w-2.5 h-2.5 text-emerald-400" /> : <Send className="w-2.5 h-2.5" />)}
                    {wasEmailed ? "Emailed" : "Email me"}
                  </button>
                  <button
                    onClick={() => void remove(j.id)}
                    disabled={isBusy}
                    title="Remove from Saved"
                    className="inline-flex items-center gap-1 text-[11px] text-muted-foreground border border-border rounded-md px-2 py-0.5 hover:border-destructive/60 hover:text-destructive transition-colors disabled:opacity-50"
                  >
                    {isBusy ? <Loader2 className="w-2.5 h-2.5 animate-spin" /> : <Trash2 className="w-2.5 h-2.5" />}
                    Remove
                  </button>
                </div>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}

// ─────────────────────────────────────────────────────────────────────────────
//  ApplicationsTab — recruiter-side inbox for every Apply-Now submission to
//  THIS owner's recruiting_jobs postings (source='own' only; aggregated ATS
//  submissions go to the third-party board, not into this inbox).
//
//  Data: GET /recruiting/me/applications/received → flat list of {appId,
//  status, candidate, fitScore, jobId, jobTitle, ...}. Grouped client-side
//  by jobId so the recruiter sees one card per posting with N applicants
//  underneath. KPI strip up top reflects the full visible set (unfiltered).
// ─────────────────────────────────────────────────────────────────────────────
function ApplicationsTab({ active }: { active: boolean }) {
  const session = useSession();
  const [items, setItems] = useState<ReceivedApplication[]>([]);
  const [loading, setLoading] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [expanded, setExpanded] = useState<Set<number>>(new Set());
  const [statusFilter, setStatusFilter] = useState<"all" | "queued" | "emailed" | "failed">("all");

  const reload = async () => {
    setLoading(true); setErr(null);
    try {
      const r = await listReceivedApplications();
      setItems(r.applications);
    } catch (e: any) {
      setErr(e?.message ?? "Failed to load applications.");
    } finally {
      setLoading(false);
    }
  };
  // Reload when the tab becomes active OR the auth identity changes underneath
  // us — otherwise sign-in while already on this tab leaves stale guest data
  // until the user manually hits Refresh.
  const ownerKey = session?.email ?? null;
  useEffect(() => {
    if (!active) return;
    if (!ownerKey) { setItems([]); return; }
    void reload();
  }, [active, ownerKey]);

  const total = items.length;
  const queued = items.filter((a) => a.appStatus === "queued").length;
  const emailed = items.filter((a) => a.appStatus === "emailed").length;
  const failed = items.filter((a) => a.appStatus === "failed").length;
  const dayMs = 24 * 60 * 60 * 1000;
  const since24h = Date.now() - dayMs;
  const last24h = items.filter((a) => new Date(a.appCreatedAt).getTime() >= since24h).length;

  const filtered = statusFilter === "all" ? items : items.filter((a) => a.appStatus === statusFilter);
  const groups = new Map<number, { jobTitle: string; jobLocation: string | null; jobStatus: string | null; rows: ReceivedApplication[] }>();
  for (const a of filtered) {
    const g = groups.get(a.jobId) ?? { jobTitle: a.jobTitle, jobLocation: a.jobLocation, jobStatus: a.jobStatus, rows: [] };
    g.rows.push(a);
    groups.set(a.jobId, g);
  }
  const grouped = Array.from(groups.entries()).sort((a, b) => {
    const aMax = Math.max(...a[1].rows.map((r) => new Date(r.appCreatedAt).getTime()));
    const bMax = Math.max(...b[1].rows.map((r) => new Date(r.appCreatedAt).getTime()));
    return bMax - aMax;
  });

  const toggle = (jobId: number) => {
    setExpanded((p) => { const n = new Set(p); if (n.has(jobId)) n.delete(jobId); else n.add(jobId); return n; });
  };

  if (!session?.email) {
    return (
      <div className="py-12 px-6 text-center text-sm text-muted-foreground rounded-xl border border-dashed border-border bg-card/30">
        Sign in with a verified email to view applications submitted to your postings.
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <div className="rounded-xl border border-border bg-card/40 p-4">
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <div>
            <div className="text-sm font-medium">Applications received</div>
            <p className="text-xs text-muted-foreground mt-0.5">
              Every Apply-Now submission to one of your postings lands here. The recruiter inbox is the sender of record — no personal Gmail in the loop.
            </p>
          </div>
          <button
            onClick={() => void reload()}
            className="inline-flex items-center gap-1.5 text-[11px] text-muted-foreground hover:text-foreground border border-border rounded-md px-2 py-1"
          >
            <RefreshCw className={`w-3 h-3 ${loading ? "animate-spin" : ""}`} /> Refresh
          </button>
        </div>
      </div>

      <div className="grid grid-cols-2 md:grid-cols-5 gap-2.5">
        <KpiCard label="Total" value={total} icon={<ClipboardList className="w-3.5 h-3.5" />} tone="default" onClick={() => setStatusFilter("all")} active={statusFilter === "all"} />
        <KpiCard label="Queued" value={queued} icon={<CircleDot className="w-3.5 h-3.5" />} tone="amber" onClick={() => setStatusFilter("queued")} active={statusFilter === "queued"} />
        <KpiCard label="Emailed" value={emailed} icon={<CheckCircle2 className="w-3.5 h-3.5" />} tone="emerald" onClick={() => setStatusFilter("emailed")} active={statusFilter === "emailed"} />
        <KpiCard label="Failed" value={failed} icon={<XCircle className="w-3.5 h-3.5" />} tone="rose" onClick={() => setStatusFilter("failed")} active={statusFilter === "failed"} />
        <KpiCard label="Last 24h" value={last24h} icon={<TrendingUp className="w-3.5 h-3.5" />} tone="primary" />
      </div>

      {err && (
        <div className="text-xs rounded-md border border-rose-500/40 bg-rose-500/10 text-rose-300 px-3 py-2">
          <AlertCircle className="inline w-3 h-3 mr-1" /> {err}
        </div>
      )}

      {!loading && grouped.length === 0 && !err && (
        <div className="py-12 px-6 text-center text-sm text-muted-foreground rounded-xl border border-dashed border-border bg-card/30">
          {total === 0
            ? "No applications yet. Publish a posting on the Job Board to start collecting Apply-Now submissions."
            : `No applications match the "${statusFilter}" filter.`}
        </div>
      )}

      <div className="space-y-2.5">
        {grouped.map(([jobId, g]) => {
          const isOpen = expanded.has(jobId);
          const lastAt = Math.max(...g.rows.map((r) => new Date(r.appCreatedAt).getTime()));
          return (
            <div key={jobId} className="rounded-xl border border-border bg-card overflow-hidden">
              <button
                onClick={() => toggle(jobId)}
                className="w-full px-4 py-3 flex items-center gap-3 hover:bg-card/60 transition-colors text-left"
              >
                {isOpen ? <ChevronDown className="w-3.5 h-3.5 text-muted-foreground shrink-0" /> : <ChevronRight className="w-3.5 h-3.5 text-muted-foreground shrink-0" />}
                <div className="flex-1 min-w-0">
                  <div className="flex items-baseline justify-between gap-3">
                    <div className="font-medium text-sm truncate">{g.jobTitle}</div>
                    <div className="shrink-0 text-[10.5px] text-muted-foreground/80 font-mono">
                      Last: {new Date(lastAt).toLocaleDateString()}
                    </div>
                  </div>
                  <div className="text-xs text-muted-foreground mt-0.5 flex flex-wrap gap-x-3 gap-y-0.5">
                    {g.jobLocation && <span>{g.jobLocation}</span>}
                    <span>{g.rows.length} {g.rows.length === 1 ? "applicant" : "applicants"}</span>
                    {g.jobStatus && <span className="font-mono uppercase tracking-wider text-[9.5px]">{g.jobStatus}</span>}
                  </div>
                </div>
              </button>

              {isOpen && (
                <div className="border-t border-border divide-y divide-border/60">
                  {g.rows
                    .slice()
                    .sort((a, b) => new Date(b.appCreatedAt).getTime() - new Date(a.appCreatedAt).getTime())
                    .map((a) => (
                      <ApplicationRow key={a.appId} a={a} />
                    ))}
                </div>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}

function KpiCard({
  label, value, icon, tone, onClick, active,
}: {
  label: string;
  value: number;
  icon: React.ReactNode;
  tone: "default" | "primary" | "amber" | "emerald" | "rose";
  onClick?: () => void;
  active?: boolean;
}) {
  const toneCls: Record<typeof tone, string> = {
    default: "text-foreground",
    primary: "text-primary",
    amber: "text-amber-400",
    emerald: "text-emerald-400",
    rose: "text-rose-400",
  };
  const borderCls = active ? "border-primary/60 bg-primary/5" : "border-border bg-card/40 hover:border-border/80";
  const inner = (
    <>
      <div className="flex items-center gap-1.5 text-[10.5px] uppercase tracking-wider text-muted-foreground">
        <span className={toneCls[tone]}>{icon}</span>
        {label}
      </div>
      <div className={`text-xl font-display mt-0.5 ${toneCls[tone]}`}>{value}</div>
    </>
  );
  if (onClick) {
    return (
      <button onClick={onClick} className={`text-left rounded-xl border ${borderCls} px-3 py-2.5 transition-colors cursor-pointer`}>
        {inner}
      </button>
    );
  }
  return <div className={`text-left rounded-xl border ${borderCls} px-3 py-2.5`}>{inner}</div>;
}

function ApplicationRow({ a }: { a: ReceivedApplication }) {
  const statusBadge =
    a.appStatus === "emailed" ? { cls: "border-emerald-500/40 bg-emerald-500/10 text-emerald-300", icon: <CheckCircle2 className="w-2.5 h-2.5" /> } :
    a.appStatus === "failed" ? { cls: "border-rose-500/40 bg-rose-500/10 text-rose-300", icon: <XCircle className="w-2.5 h-2.5" /> } :
    { cls: "border-amber-500/40 bg-amber-500/10 text-amber-300", icon: <CircleDot className="w-2.5 h-2.5" /> };

  return (
    <div className="px-4 py-3">
      <div className="flex items-start gap-3">
        <div className="shrink-0 w-7 h-7 rounded-full bg-card border border-border flex items-center justify-center text-muted-foreground">
          <User2 className="w-3.5 h-3.5" />
        </div>
        <div className="flex-1 min-w-0">
          <div className="flex items-baseline gap-2 flex-wrap">
            <div className="text-sm font-medium truncate">
              {a.candidateName || a.candidateEmail || "(no name on resume)"}
            </div>
            <span className={`inline-flex items-center gap-1 px-1.5 py-0.5 rounded text-[9.5px] font-mono tracking-widest uppercase border ${statusBadge.cls}`}>
              {statusBadge.icon}
              {a.appStatus}
            </span>
            {typeof a.fitScore === "number" && (
              <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded text-[9.5px] font-mono tracking-widest border border-primary/40 bg-primary/10 text-primary">
                FIT {a.fitScore}
              </span>
            )}
          </div>
          <div className="mt-0.5 text-xs text-muted-foreground flex flex-wrap gap-x-3 gap-y-0.5">
            {a.candidateEmail && (
              <a href={`mailto:${a.candidateEmail}`} className="hover:text-primary inline-flex items-center gap-1">
                <Mail className="w-3 h-3" /> {a.candidateEmail}
              </a>
            )}
            <span className="inline-flex items-center gap-1">
              <FileText className="w-3 h-3" /> {a.resumeFilename}
            </span>
            <span className="inline-flex items-center gap-1 font-mono text-[10.5px]">
              <Clock className="w-3 h-3" /> {new Date(a.appCreatedAt).toLocaleString()}
            </span>
          </div>
          {a.notes && (
            <div className="mt-1.5 text-xs text-muted-foreground italic border-l-2 border-border pl-2">
              "{a.notes}"
            </div>
          )}
          {a.appStatus === "failed" && a.emailError && (
            <div className="mt-1.5 text-[11px] text-rose-300 inline-flex items-start gap-1">
              <AlertCircle className="w-3 h-3 mt-0.5 shrink-0" />
              <span>{a.emailError}</span>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
