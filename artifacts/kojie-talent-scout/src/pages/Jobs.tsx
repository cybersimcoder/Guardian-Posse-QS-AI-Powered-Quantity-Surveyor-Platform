import { useEffect, useState } from "react";
import { Link, useLocation } from "wouter";
import {
  Briefcase, Search, RefreshCw, Plus, ExternalLink, ArrowRight, Shield,
} from "lucide-react";
import SiteMeta from "@/components/SiteMeta";
import { KojieLogo } from "@/components/Logo";
import { RecruitingNav } from "@/components/RecruitingNav";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Tabs, TabsList, TabsTrigger, TabsContent } from "@/components/ui/tabs";
import {
  Select, SelectContent, SelectItem, SelectTrigger, SelectValue,
} from "@/components/ui/select";
import { API_BASE, recruitingHeaders as apiHeaders } from "@/lib/recruitingApi";
import {
  guessDomainFromJob, FINDER_PREFILL_KEY,
  type LeadFinderPrefill,
} from "@/lib/jobsShared";

// ─────────────────────────────────────────────────────────────────────────────
//  Public Job Board (Greenhouse / Lever / Workable / SmartRecruiters / Ashby
//  + recruiter-published roles).  Styled to match the rest of the Talent
//  Scout app — fixed glass header, font-display headings with the gold
//  italic accent, shadcn Card/Tabs/Select primitives.  Data plumbing
//  (aggregate fetch, prefill bridge to Lead Finder, posting submit) is
//  unchanged from the legacy inline-styled version.
// ─────────────────────────────────────────────────────────────────────────────

type SubTab = "board" | "postings";
const TABS: SubTab[] = ["board", "postings"];

function readTabFromUrl(): SubTab {
  if (typeof window === "undefined") return "board";
  const t = new URLSearchParams(window.location.search).get("tab") as SubTab | null;
  return t && TABS.includes(t) ? t : "board";
}

export default function Jobs() {
  const [, setLocation] = useLocation();
  const [tab, setTabState] = useState<SubTab>(readTabFromUrl);
  const [status, setStatus] = useState<{
    apollo?: { configured: boolean };
    hunter?: { configured: boolean };
  }>({});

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
    const onPop = () => setTabState(readTabFromUrl());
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
        title="Job Board — Kojie Talent Scout · Greenhouse, Lever, Workable, SmartRecruiters, Ashby"
        description="Aggregated public job postings from Greenhouse, Lever, Workable, SmartRecruiters, and Ashby — plus recruiter postings. Free to browse and apply. Click 'Find people' on any role to surface candidates in the Lead Finder (sign-in required to protect Apollo and Hunter API credits)."
        path="/jobs"
        keywords="aggregated job board, Greenhouse jobs API, Lever jobs API, Workable jobs API, SmartRecruiters jobs, Ashby jobs, nuclear engineering jobs, MARSSIM jobs, ICS cybersecurity jobs, recruiter posting platform"
        jsonLd={[
          {
            "@context": "https://schema.org",
            "@type": "BreadcrumbList",
            itemListElement: [
              { "@type": "ListItem", position: 1, name: "Kojie.works", item: "https://kojie.works/" },
              { "@type": "ListItem", position: 2, name: "Talent Scout", item: "https://kojie.works/talent-scout/" },
              { "@type": "ListItem", position: 3, name: "Jobs", item: "https://kojie.works/talent-scout/jobs" },
            ],
          },
          {
            "@context": "https://schema.org",
            "@type": "CollectionPage",
            name: "Aggregated Engineering & Recruiting Job Board",
            url: "https://kojie.works/talent-scout/jobs",
            description: "Live aggregated postings from Greenhouse, Lever, Workable, SmartRecruiters, and Ashby plus recruiter-published roles.",
            isPartOf: { "@id": "https://kojie.works/talent-scout/#website" },
          },
        ]}
      />

      {/* Public nav — mirrors Home so the brand feels identical end-to-end. */}
      <header className="fixed top-0 left-0 right-0 z-50 glass-panel border-b border-border">
        <div className="max-w-7xl mx-auto px-6 h-16 flex items-center justify-between">
          <Link href="/"><KojieLogo size="md" /></Link>
          <div className="flex items-center gap-4">
            <Link href="/auth" className="text-sm font-medium text-muted-foreground hover:text-foreground transition-colors">
              Sign in
            </Link>
            <Link href="/auth">
              <Button size="sm" className="bg-primary text-primary-foreground hover:bg-primary/90">
                Get Started
              </Button>
            </Link>
          </div>
        </div>
      </header>

      <main className="flex-1 pt-24 pb-16 px-6">
        <div className="max-w-7xl mx-auto">
          {/* Cross-app recruiting nav — same chips visible on Moderation,
              AppLayout, and here so users can see at a glance how many jobs
              are pending review vs live on this board. */}
          <RecruitingNav current="board" />

          {/* Hero */}
          <div className="mb-10">
            <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full border border-primary/30 bg-primary/10 text-primary text-xs font-mono uppercase tracking-wider mb-4">
              <Briefcase className="w-3.5 h-3.5" />
              <span>Jobs · Public Board</span>
            </div>
            <h1 className="text-4xl md:text-5xl font-display font-bold leading-tight mb-3">
              Job Board.{" "}
              <em className="gold-text not-italic md:italic">Aggregate, post, and route candidates.</em>
            </h1>
            <p className="text-base text-muted-foreground leading-relaxed max-w-3xl">
              Aggregated listings from public board APIs (Greenhouse, Lever, Workable, SmartRecruiters,
              Ashby) plus your own postings. Click <span className="text-foreground font-medium">Find people</span> on any
              job to open the Lead Finder and Pipeline (sign-in required — protects Apollo / Hunter credits).
            </p>
          </div>

          {/* Integration status strip */}
          <div className="flex flex-wrap gap-2 mb-8 items-center">
            <StatusPill name="Apollo" ok={!!status.apollo?.configured} />
            <StatusPill name="Hunter" ok={!!status.hunter?.configured} />
            <StatusPill name="Greenhouse boards" ok openApi />
            <StatusPill name="Lever boards" ok openApi />
            <StatusPill name="Workable boards" ok openApi />
            <StatusPill name="SmartRecruiters" ok openApi />
            <StatusPill name="Ashby" ok openApi />
            <Button
              variant="outline" size="sm" className="ml-auto gap-1.5 border-gold/40 text-gold hover:bg-gold/10 hover:text-gold"
              onClick={() => setLocation("/app/finder")}
              title="Sign-in required"
            >
              Lead Finder &amp; Pipeline <ArrowRight className="w-3.5 h-3.5" />
            </Button>
          </div>

          {/* Tabs */}
          <Tabs value={tab} onValueChange={(v) => setTab(v as SubTab)} className="space-y-6">
            <TabsList className="bg-card border border-border h-auto p-1">
              <TabsTrigger value="board" className="gap-2 data-[state=active]:bg-primary/10 data-[state=active]:text-primary">
                <Briefcase className="w-3.5 h-3.5" /> Job Board
              </TabsTrigger>
              <TabsTrigger value="postings" className="gap-2 data-[state=active]:bg-primary/10 data-[state=active]:text-primary">
                <Plus className="w-3.5 h-3.5" /> My Postings
              </TabsTrigger>
            </TabsList>

            <TabsContent value="board" className="mt-0">
              <JobBoardTab onFindPeople={sendToLeadFinder} />
            </TabsContent>
            <TabsContent value="postings" className="mt-0">
              <MyPostingsTab />
            </TabsContent>
          </Tabs>
        </div>
      </main>

      <footer className="bg-background border-t border-border py-10 px-6">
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
type Source = "greenhouse" | "lever" | "workable" | "smartrecruiters" | "ashby";

function JobBoardTab({ onFindPeople }: { onFindPeople: (job: any) => void }) {
  const [aggJobs, setAggJobs] = useState<any[]>([]);
  const [ownJobs, setOwnJobs] = useState<any[]>([]);
  const [source, setSource] = useState<Source>("greenhouse");
  const [boardToken, setBoardToken] = useState("");
  const [loading, setLoading] = useState(false);
  const [filter, setFilter] = useState("");
  const [msg, setMsg] = useState<{ tone: "ok" | "err"; text: string } | null>(null);

  const asArray = (x: unknown) => (Array.isArray(x) ? x : []);
  const reload = () => {
    fetch(`${API_BASE}/api/recruiting/jobs/aggregated`, { headers: apiHeaders() })
      .then((r) => r.json()).then((d) => setAggJobs(asArray(d))).catch(() => {});
    fetch(`${API_BASE}/api/recruiting/jobs?status=open`, { headers: apiHeaders() })
      .then((r) => r.json()).then((d) => setOwnJobs(asArray(d))).catch(() => {});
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
  const filtered = filter
    ? allJobs.filter((j) =>
        `${j.title} ${j.companyName ?? ""} ${j.location ?? ""}`.toLowerCase().includes(filter.toLowerCase()))
    : allJobs;

  const SOURCE_META: Record<Source, { placeholder: string; hint: React.ReactNode }> = {
    greenhouse:      { placeholder: "Board token (e.g. 'anthropic', 'openai', 'stripe')",     hint: <>Find the slug at <code className="font-mono text-foreground/70">boards.greenhouse.io/&lt;slug&gt;</code>.</> },
    lever:           { placeholder: "Lever company slug (e.g. 'spotify', 'netflix')",         hint: <>Find the slug at <code className="font-mono text-foreground/70">jobs.lever.co/&lt;slug&gt;</code>.</> },
    workable:        { placeholder: "Workable subdomain (e.g. 'shopify', 'remote')",          hint: <>Find the slug at <code className="font-mono text-foreground/70">apply.workable.com/&lt;slug&gt;</code>.</> },
    smartrecruiters: { placeholder: "SmartRecruiters company name (e.g. 'BWXTechnologies')",  hint: <>Use the company name as it appears at <code className="font-mono text-foreground/70">careers.smartrecruiters.com/&lt;name&gt;</code>.</> },
    ashby:           { placeholder: "Ashby company slug (e.g. 'radiant', 'notion')",          hint: <>Find the slug at <code className="font-mono text-foreground/70">jobs.ashbyhq.com/&lt;slug&gt;</code>.</> },
  };
  const meta = SOURCE_META[source];

  return (
    <div className="space-y-5">
      {/* Aggregator card */}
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

      {/* Filter */}
      <Input
        placeholder="Filter by title, company, location…"
        value={filter}
        onChange={(e) => setFilter(e.target.value)}
        className="w-full"
      />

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
              {j._kind === "own" ? "OURS" : (j.source || "EXT").toUpperCase()}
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
              <div className="text-xs text-muted-foreground mt-0.5">
                {[j.companyName, j.department, j.location, j.workType].filter(Boolean).join(" · ")}
              </div>
              <div className="mt-2">
                <button
                  onClick={() => onFindPeople(j)}
                  title={`Open Lead Finder pre-loaded with ${j.companyName || j.boardToken || "this company"} (sign-in required)`}
                  className="inline-flex items-center gap-1 text-[11px] text-muted-foreground border border-border rounded-md px-2 py-0.5 hover:border-primary/60 hover:text-primary transition-colors"
                >
                  <Search className="w-2.5 h-2.5" /> Find people @ {j.companyName || j.boardToken || "company"}
                </button>
              </div>
            </div>
          </div>
        ))}
      </div>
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

  const reload = () => fetch(`${API_BASE}/api/recruiting/jobs?mine=1`, { headers: apiHeaders() })
    .then((r) => r.json())
    .then((d) => setJobs(Array.isArray(d) ? d : []))
    .catch(() => {});
  useEffect(() => { reload(); }, []);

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

  return (
    <div className="space-y-4">
      <div className="flex justify-end">
        <Button onClick={() => setShowForm(!showForm)} className="gap-1.5">
          <Plus className="w-3.5 h-3.5" /> {showForm ? "Cancel" : "New posting"}
        </Button>
      </div>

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
            </div>
          );
        })}
      </div>
    </div>
  );
}
