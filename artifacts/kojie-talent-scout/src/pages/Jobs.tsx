import { useEffect, useState } from "react";
import { useLocation } from "wouter";
import {
  Briefcase, Search, RefreshCw, Plus, ExternalLink, ArrowRight,
} from "lucide-react";
import SiteMeta from "@/components/SiteMeta";
import { RecruitingNav } from "@/components/RecruitingNav";
import { API_BASE, recruitingHeaders as apiHeaders } from "@/lib/recruitingApi";
import {
  teal, gold, bg, card, border, muted, text,
  inpStyle, selStyle, btnPrimary,
  guessDomainFromJob, FINDER_PREFILL_KEY,
  type LeadFinderPrefill,
} from "@/lib/jobsShared";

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
  // /app/finder. Protected encodes the requested path as ?next=, and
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
    <div style={{ background: bg, color: text, minHeight: "100vh", padding: "24px 28px" }}>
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
      <div style={{ maxWidth: 1240, margin: "0 auto" }}>
        {/* Cross-app recruiting nav — same chips visible on Moderation,
            AppLayout, and here so users can see at a glance how many jobs
            are pending review vs live on this board. Wrapped in a div so
            the Tailwind classes inside RecruitingNav render correctly even
            though this page uses inline styles. */}
        <div style={{ marginBottom: 18 }}>
          <RecruitingNav current="board" />
        </div>
        <div style={{ marginBottom: 18 }}>
          <div style={{ fontSize: 11, letterSpacing: "0.2em", color: teal, marginBottom: 6 }}>
            JOBS &middot; PUBLIC BOARD
          </div>
          <h1 style={{
            fontFamily: "'Cormorant Garamond', serif", fontSize: 36, fontWeight: 500,
            margin: "0 0 6px", lineHeight: 1.15,
          }}>
            Job Board. <em style={{ color: gold }}>Aggregate, post, and route candidates.</em>
          </h1>
          <p style={{ color: muted, fontSize: 13.5, lineHeight: 1.55, margin: 0, maxWidth: 760 }}>
            Aggregated listings from public board APIs (Greenhouse, Lever, Workable, SmartRecruiters,
            Ashby) plus your own postings. Click <strong>Find people</strong> on any job to open the
            Lead Finder and Pipeline (sign-in required &mdash; protects Apollo/Hunter credits).
          </p>
        </div>

        <div style={{ display: "flex", flexWrap: "wrap", gap: 8, marginBottom: 18 }}>
          <StatusPill name="Apollo" ok={!!status.apollo?.configured} />
          <StatusPill name="Hunter" ok={!!status.hunter?.configured} />
          <StatusPill name="Greenhouse boards" ok openApi />
          <StatusPill name="Lever boards" ok openApi />
          <StatusPill name="Workable boards" ok openApi />
          <StatusPill name="SmartRecruiters" ok openApi />
          <StatusPill name="Ashby" ok openApi />
          <button
            onClick={() => setLocation("/app/finder")}
            title="Sign-in required"
            style={{
              marginLeft: "auto",
              display: "inline-flex", alignItems: "center", gap: 6,
              padding: "5px 10px", borderRadius: 999,
              background: `${gold}10`, border: `1px solid ${gold}55`,
              color: gold, fontSize: 11, fontFamily: "ui-monospace, monospace", cursor: "pointer",
            }}
          >
            Lead Finder &amp; Pipeline <ArrowRight size={11} />
          </button>
        </div>

        <div style={{ display: "flex", gap: 4, borderBottom: `1px solid ${border}`, marginBottom: 20 }}>
          {[
            { k: "board" as const, label: "Job Board", icon: Briefcase },
            { k: "postings" as const, label: "My Postings", icon: Plus },
          ].map((t) => {
            const Ico = t.icon;
            const active = tab === t.k;
            return (
              <button
                key={t.k}
                onClick={() => setTab(t.k)}
                style={{
                  padding: "10px 16px", background: "transparent", border: "none",
                  borderBottom: active ? `2px solid ${teal}` : "2px solid transparent",
                  color: active ? text : muted,
                  fontWeight: active ? 600 : 500, fontSize: 13.5,
                  cursor: "pointer", display: "inline-flex", alignItems: "center", gap: 8,
                }}
              >
                <Ico size={14} /> {t.label}
              </button>
            );
          })}
        </div>

        {tab === "board" && <JobBoardTab onFindPeople={sendToLeadFinder} />}
        {tab === "postings" && <MyPostingsTab />}
      </div>
    </div>
  );
}

function StatusPill({ name, ok, openApi }: { name: string; ok: boolean; openApi?: boolean }) {
  const color = ok ? teal : "#ef4444";
  return (
    <span style={{
      display: "inline-flex", alignItems: "center", gap: 6,
      padding: "5px 10px", borderRadius: 999,
      background: `${color}10`, border: `1px solid ${color}44`,
      fontSize: 11, color, fontFamily: "ui-monospace, monospace",
    }}>
      <span style={{ width: 6, height: 6, borderRadius: 999, background: color }} />
      {name} &middot; {ok ? (openApi ? "open API" : "configured") : "missing key"}
    </span>
  );
}

// ── JOB BOARD TAB ──────────────────────────────────────────────────────────
function JobBoardTab({ onFindPeople }: { onFindPeople: (job: any) => void }) {
  const [aggJobs, setAggJobs] = useState<any[]>([]);
  const [ownJobs, setOwnJobs] = useState<any[]>([]);
  const [source, setSource] = useState<"greenhouse" | "lever" | "workable" | "smartrecruiters" | "ashby">("greenhouse");
  const [boardToken, setBoardToken] = useState("");
  const [loading, setLoading] = useState(false);
  const [filter, setFilter] = useState("");
  const [msg, setMsg] = useState<string | null>(null);

  const asArray = (x: unknown) => (Array.isArray(x) ? x : []);
  const reload = () => {
    fetch(`${API_BASE}/api/recruiting/jobs/aggregated`, { headers: apiHeaders() }).then((r) => r.json()).then((d) => setAggJobs(asArray(d))).catch(() => {});
    fetch(`${API_BASE}/api/recruiting/jobs?status=open`, { headers: apiHeaders() }).then((r) => r.json()).then((d) => setOwnJobs(asArray(d))).catch(() => {});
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
      if (!r.ok) setMsg(`Error: ${j.error || j.message || `HTTP ${r.status}`}`);
      else {
        const removedSuffix = j.removed ? ` · ${j.removed} stale removed` : "";
        setMsg(`Pulled ${j.fetched} jobs · ${j.upserted} saved${removedSuffix}`);
        reload();
      }
    } catch (e: any) { setMsg(`Error: ${e.message}`); }
    finally { setLoading(false); }
  };

  const allJobs = [
    ...ownJobs.map((j) => ({ ...j, _kind: "own" as const })),
    ...aggJobs.map((j) => ({ ...j, _kind: "agg" as const })),
  ];
  const filtered = filter
    ? allJobs.filter((j) =>
        `${j.title} ${j.companyName ?? ""} ${j.location ?? ""}`.toLowerCase().includes(filter.toLowerCase()))
    : allJobs;

  const SOURCE_META: Record<typeof source, { placeholder: string; hint: React.ReactNode }> = {
    greenhouse:      { placeholder: "Board token (e.g. 'anthropic', 'openai', 'stripe')",     hint: <>Find the slug at <code>boards.greenhouse.io/&lt;slug&gt;</code>.</> },
    lever:           { placeholder: "Lever company slug (e.g. 'spotify', 'netflix')",         hint: <>Find the slug at <code>jobs.lever.co/&lt;slug&gt;</code>.</> },
    workable:        { placeholder: "Workable subdomain (e.g. 'shopify', 'remote')",          hint: <>Find the slug at <code>apply.workable.com/&lt;slug&gt;</code>.</> },
    smartrecruiters: { placeholder: "SmartRecruiters company name (e.g. 'BWXTechnologies')",  hint: <>Use the company name as it appears at <code>careers.smartrecruiters.com/&lt;name&gt;</code>.</> },
    ashby:           { placeholder: "Ashby company slug (e.g. 'radiant', 'notion')",          hint: <>Find the slug at <code>jobs.ashbyhq.com/&lt;slug&gt;</code>.</> },
  };
  const meta = SOURCE_META[source];

  return (
    <div>
      <style>{`@keyframes kj-spin { from { transform: rotate(0deg); } to { transform: rotate(360deg); } }`}</style>
      <div style={{ background: card, border: `1px solid ${border}`, borderRadius: 12, padding: 16, marginBottom: 16 }}>
        <div style={{ fontSize: 11, letterSpacing: "0.15em", color: gold, marginBottom: 10 }}>
          PULL FROM A PUBLIC BOARD
        </div>
        <div style={{ display: "flex", flexWrap: "wrap", gap: 8, alignItems: "center" }}>
          <select value={source} onChange={(e) => { setSource(e.target.value as any); setMsg(null); }} style={selStyle}>
            <option value="greenhouse">Greenhouse</option>
            <option value="lever">Lever</option>
            <option value="workable">Workable</option>
            <option value="smartrecruiters">SmartRecruiters</option>
            <option value="ashby">Ashby</option>
          </select>
          <input
            placeholder={meta.placeholder}
            value={boardToken}
            onChange={(e) => setBoardToken(e.target.value)}
            onKeyDown={(e) => { if (e.key === "Enter" && boardToken.trim() && !loading) aggregate(); }}
            style={{ ...inpStyle, flex: "1 1 280px" }}
          />
          <button
            onClick={aggregate}
            disabled={loading || !boardToken.trim()}
            title={!boardToken.trim() ? `Enter a ${source} board token first` : `Pull jobs from ${source}`}
            style={{
              ...btnPrimary,
              opacity: loading || !boardToken.trim() ? 0.55 : 1,
              cursor: loading || !boardToken.trim() ? "not-allowed" : "pointer",
            }}
          >
            <RefreshCw size={13} style={loading ? { animation: "kj-spin 0.9s linear infinite" } : undefined} />
            {loading ? `Pulling from ${source}…` : `Pull from ${source.charAt(0).toUpperCase() + source.slice(1)}`}
          </button>
        </div>
        <div style={{ fontSize: 11, color: muted, marginTop: 8, lineHeight: 1.5 }}>
          {meta.hint}
        </div>
        {msg && <div style={{ marginTop: 10, fontSize: 12, color: msg.startsWith("Error") ? "#fca5a5" : teal }}>{msg}</div>}
      </div>

      <div style={{ marginBottom: 12 }}>
        <input
          placeholder="Filter by title, company, location…"
          value={filter}
          onChange={(e) => setFilter(e.target.value)}
          style={{ ...inpStyle, width: "100%" }}
        />
      </div>

      <div style={{ display: "grid", gap: 10 }}>
        {filtered.length === 0 && (
          <div style={{ padding: 24, textAlign: "center", color: muted, background: card, border: `1px solid ${border}`, borderRadius: 12 }}>
            No jobs yet. Pull from a board above or post your own under "My Postings".
          </div>
        )}
        {filtered.map((j: any) => (
          <div key={`${j._kind}-${j.id}`} style={{ display: "flex", gap: 12, alignItems: "flex-start", background: card, border: `1px solid ${border}`, borderRadius: 12, padding: "14px 16px" }}>
            <div style={{
              flex: "0 0 auto", padding: "3px 8px", borderRadius: 6,
              background: j._kind === "own" ? `${gold}15` : `${teal}15`,
              border: `1px solid ${j._kind === "own" ? gold : teal}55`,
              color: j._kind === "own" ? gold : teal,
              fontSize: 9.5, fontFamily: "ui-monospace, monospace", letterSpacing: "1.1px",
              alignSelf: "flex-start", marginTop: 2,
            }}>
              {j._kind === "own" ? "OURS" : (j.source || "EXT").toUpperCase()}
            </div>
            <div style={{ flex: 1, minWidth: 0 }}>
              <div style={{ display: "flex", justifyContent: "space-between", gap: 12, alignItems: "baseline" }}>
                <div style={{ fontWeight: 600, fontSize: 14, color: text }}>{j.title}</div>
                {j.applyUrl && (
                  <a href={j.applyUrl} target="_blank" rel="noreferrer" style={{ fontSize: 11.5, color: teal, textDecoration: "none", display: "inline-flex", gap: 4, alignItems: "center", flex: "0 0 auto" }}>
                    Apply <ExternalLink size={11} />
                  </a>
                )}
              </div>
              <div style={{ fontSize: 12, color: muted, marginTop: 2 }}>
                {[j.companyName, j.department, j.location, j.workType].filter(Boolean).join(" · ")}
              </div>
              <div style={{ marginTop: 8 }}>
                <button
                  onClick={() => onFindPeople(j)}
                  title={`Open Lead Finder pre-loaded with ${j.companyName || j.boardToken || "this company"} (sign-in required)`}
                  style={{
                    background: "transparent", border: `1px solid ${border}`,
                    color: muted, fontSize: 11, padding: "3px 8px", borderRadius: 6,
                    cursor: "pointer", display: "inline-flex", alignItems: "center", gap: 4,
                  }}
                  onMouseEnter={(e) => { e.currentTarget.style.borderColor = teal; e.currentTarget.style.color = teal; }}
                  onMouseLeave={(e) => { e.currentTarget.style.borderColor = border; e.currentTarget.style.color = muted; }}
                >
                  <Search size={10} /> Find people @ {j.companyName || j.boardToken || "company"}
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

  const reload = () => fetch(`${API_BASE}/api/recruiting/jobs?mine=1`, { headers: apiHeaders() }).then((r) => r.json()).then((d) => setJobs(Array.isArray(d) ? d : [])).catch(() => {});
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
    <div>
      <div style={{ display: "flex", justifyContent: "flex-end", marginBottom: 12 }}>
        <button onClick={() => setShowForm(!showForm)} style={btnPrimary}>
          <Plus size={13} /> {showForm ? "Cancel" : "New posting"}
        </button>
      </div>

      {showForm && (
        <div style={{ background: card, border: `1px solid ${border}`, borderRadius: 12, padding: 16, marginBottom: 16, display: "grid", gap: 10 }}>
          <input placeholder="Job title *" value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} style={inpStyle} />
          <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 10 }}>
            <input placeholder="Department" value={form.department} onChange={(e) => setForm({ ...form, department: e.target.value })} style={inpStyle} />
            <input placeholder="Location" value={form.location} onChange={(e) => setForm({ ...form, location: e.target.value })} style={inpStyle} />
          </div>
          <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr 1fr", gap: 10 }}>
            <select value={form.workType} onChange={(e) => setForm({ ...form, workType: e.target.value })} style={selStyle}>
              <option value="remote">Remote</option><option value="hybrid">Hybrid</option><option value="onsite">On-site</option>
            </select>
            <select value={form.employmentType} onChange={(e) => setForm({ ...form, employmentType: e.target.value })} style={selStyle}>
              <option value="full-time">Full-time</option><option value="contract">Contract</option><option value="part-time">Part-time</option>
            </select>
            <select value={form.status} onChange={(e) => setForm({ ...form, status: e.target.value })} style={selStyle}>
              <option value="draft">Draft</option><option value="open">Open</option><option value="closed">Closed</option>
            </select>
          </div>
          <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 10 }}>
            <input placeholder="Comp min ($)" value={form.compensationMin} onChange={(e) => setForm({ ...form, compensationMin: e.target.value })} style={inpStyle} />
            <input placeholder="Comp max ($)" value={form.compensationMax} onChange={(e) => setForm({ ...form, compensationMax: e.target.value })} style={inpStyle} />
          </div>
          <input placeholder="Apply URL (optional)" value={form.applyUrl} onChange={(e) => setForm({ ...form, applyUrl: e.target.value })} style={inpStyle} />
          <textarea placeholder="Description" value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} style={{ ...inpStyle, minHeight: 80, fontFamily: "inherit" }} />
          <textarea placeholder="Requirements" value={form.requirements} onChange={(e) => setForm({ ...form, requirements: e.target.value })} style={{ ...inpStyle, minHeight: 60, fontFamily: "inherit" }} />
          <button onClick={submit} style={btnPrimary}>Create posting</button>
        </div>
      )}

      <div style={{ display: "grid", gap: 10 }}>
        {jobs.length === 0 && (
          <div style={{ padding: 24, textAlign: "center", color: muted, background: card, border: `1px solid ${border}`, borderRadius: 12 }}>
            No postings yet. Click "New posting" above.
          </div>
        )}
        {jobs.map((j: any) => (
          <div key={j.id} style={{ background: card, border: `1px solid ${border}`, borderRadius: 12, padding: 14 }}>
            <div style={{ display: "flex", justifyContent: "space-between", gap: 12, alignItems: "baseline" }}>
              <div style={{ fontWeight: 600, fontSize: 14, color: text }}>{j.title}</div>
              <div style={{ display: "flex", gap: 6, flex: "0 0 auto" }}>
                {(() => {
                  const m = j.moderationStatus || "pending";
                  const palette = m === "approved"
                    ? { bg: `${teal}15`, fg: teal, bd: `${teal}55` }
                    : m === "rejected"
                      ? { bg: "rgba(252,165,165,0.10)", fg: "#fca5a5", bd: "rgba(252,165,165,0.4)" }
                      : { bg: `${gold}15`, fg: gold, bd: `${gold}55` };
                  return (
                    <span title={m === "pending" ? "Awaiting admin approval before it appears on the public board" : undefined} style={{
                      fontSize: 10, fontFamily: "ui-monospace, monospace", letterSpacing: "1px",
                      padding: "2px 8px", borderRadius: 6,
                      background: palette.bg, color: palette.fg, border: `1px solid ${palette.bd}`,
                    }}>{m.toUpperCase()}</span>
                  );
                })()}
                <span style={{
                  fontSize: 10, fontFamily: "ui-monospace, monospace", letterSpacing: "1px",
                  padding: "2px 8px", borderRadius: 6,
                  background: j.status === "open" ? `${teal}15` : "rgba(255,255,255,0.05)",
                  color: j.status === "open" ? teal : muted,
                  border: `1px solid ${j.status === "open" ? teal : "rgba(255,255,255,0.15)"}55`,
                }}>{j.status?.toUpperCase()}</span>
              </div>
            </div>
            <div style={{ fontSize: 12, color: muted, marginTop: 4 }}>
              {[j.department, j.location, j.workType, j.employmentType].filter(Boolean).join(" · ")}
            </div>
            {j.description && (
              <div style={{ fontSize: 12.5, color: muted, marginTop: 8, lineHeight: 1.5, opacity: 0.8 }}>
                {j.description.slice(0, 200)}{j.description.length > 200 ? "…" : ""}
              </div>
            )}
          </div>
        ))}
      </div>
    </div>
  );
}
