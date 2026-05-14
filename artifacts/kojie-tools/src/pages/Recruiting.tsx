import { useEffect, useState, type CSSProperties } from "react";
import {
  Briefcase, Search, GitBranch, RefreshCw, Plus, ExternalLink,
  Mail, AlertCircle,
} from "lucide-react";
import { API_BASE, recruitingHeaders as apiHeaders } from "../lib/recruitingApi";

const teal = "#00c8a0";
const gold = "#d4a843";
const bg = "#080b0d";
const card = "#0f1316";
const border = "rgba(255,255,255,0.08)";
const muted = "rgba(255,255,255,0.55)";
const text = "rgba(255,255,255,0.92)";


type Tab = "board" | "postings" | "finder" | "pipeline";
const TABS: Tab[] = ["board", "postings", "finder", "pipeline"];

// Bridge payload sent from Job Board → Lead Finder when the user clicks
// "Find people" on a job card. The domain is a best-effort guess (board
// tokens for Greenhouse/Lever/Workable/Ashby are usually company slugs);
// the LeadFinder shows it as a confirmable hint, not an auto-search.
export type LeadFinderPrefill = {
  companyName: string;
  domainHint: string;
  source: string;
  jobTitle?: string;
  ts: number;
};

// Build a LinkedIn people-search deep-link for an Apollo-obfuscated row.
// We CANNOT claim to have found the person — Apollo Search redacts last
// names and never returns linkedin_url for discovery records. The honest
// fallback is to hand the user a pre-filled LinkedIn search so they can
// confirm identity manually. Returns "" if there's nothing useful to query.
export function linkedInSearchUrl(firstName?: string, companyName?: string, title?: string): string {
  const parts = [firstName, companyName, title].map((p) => String(p || "").trim()).filter(Boolean);
  if (parts.length === 0) return "";
  const q = encodeURIComponent(parts.join(" "));
  return `https://www.linkedin.com/search/results/people/?keywords=${q}&origin=GLOBAL_SEARCH_HEADER`;
}

// Best-effort domain guess from a job's boardToken / applyUrl. Returns ""
// when nothing reasonable can be inferred — the LeadFinder will then show
// the prefill banner with an empty domain field for the user to fill in.
export function guessDomainFromJob(job: any): string {
  // 1) If applyUrl points at the company's own host (not the ATS), use it.
  const ats = /(greenhouse|lever|workable|smartrecruiters|ashbyhq|myworkdayjobs)\./i;
  if (job?.applyUrl) {
    try {
      const host = new URL(job.applyUrl).hostname.replace(/^www\./, "");
      if (host && !ats.test(host)) return host;
    } catch {}
  }
  // 2) Greenhouse/Lever/Workable/Ashby tokens are usually a company slug.
  //    Workable can be "shopify-careers" — strip common suffixes.
  const tok = String(job?.boardToken || "").trim().toLowerCase()
    .replace(/[^a-z0-9-]/g, "")
    .replace(/-(careers|jobs|hr|talent)$/i, "");
  if (tok) return `${tok}.com`;
  // 3) Last resort: derive from companyName (lowercase, alpha-only).
  const name = String(job?.companyName || "").toLowerCase().replace(/[^a-z0-9]/g, "");
  return name ? `${name}.com` : "";
}

function readTabFromUrl(): Tab {
  if (typeof window === "undefined") return "board";
  const t = new URLSearchParams(window.location.search).get("tab") as Tab | null;
  return t && TABS.includes(t) ? t : "board";
}

export default function Recruiting() {
  const [tab, setTabState] = useState<Tab>(readTabFromUrl);
  const [bridgePrefill, setBridgePrefill] = useState<LeadFinderPrefill | null>(null);
  const [status, setStatus] = useState<{
    apollo?: { configured: boolean };
    hunter?: { configured: boolean };
  }>({});

  // Triggered from a JobBoard card. Switches the tab and stashes a prefill
  // payload for the LeadFinder to consume. We don't auto-run the search —
  // the user must click "Run lookup" so a wrong board-token guess never
  // burns Apollo/Hunter credits.
  const sendToLeadFinder = (job: any) => {
    setBridgePrefill({
      companyName: String(job?.companyName || job?.boardToken || "").trim() || "this company",
      domainHint: guessDomainFromJob(job),
      source: String(job?.source || job?._kind || "job-board"),
      jobTitle: job?.title ? String(job.title) : undefined,
      ts: Date.now(),
    });
    setTab("finder");
  };

  // Tab → URL sync so screenshots, bookmarks, and back-button work.
  const setTab = (t: Tab) => {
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
      <div style={{ maxWidth: 1240, margin: "0 auto" }}>
        <div style={{ marginBottom: 18 }}>
          <div style={{ fontSize: 11, letterSpacing: "0.2em", color: teal, marginBottom: 6 }}>
            RECRUITING &amp; TALENT
          </div>
          <h1 style={{
            fontFamily: "'Cormorant Garamond', serif", fontSize: 36, fontWeight: 500,
            margin: "0 0 6px", lineHeight: 1.15,
          }}>
            Lead from the front. <em style={{ color: gold }}>Find people. Post jobs. Run a pipeline.</em>
          </h1>
          <p style={{ color: muted, fontSize: 13.5, lineHeight: 1.55, margin: 0, maxWidth: 760 }}>
            Aggregated job listings from public boards APIs (Greenhouse, Lever, Workable, SmartRecruiters,
            Ashby) plus our own postings, Apollo + Hunter people enrichment, and a discovernewleads-style
            pipeline — all in one place.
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
        </div>

        <div style={{ display: "flex", gap: 4, borderBottom: `1px solid ${border}`, marginBottom: 20 }}>
          {[
            { k: "board" as const,    label: "Job Board",   icon: Briefcase },
            { k: "postings" as const, label: "My Postings", icon: Plus },
            { k: "finder" as const,   label: "Lead Finder", icon: Search },
            { k: "pipeline" as const, label: "Pipeline",    icon: GitBranch },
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

        {tab === "board"    && <JobBoardTab onFindPeople={sendToLeadFinder} />}
        {tab === "postings" && <MyPostingsTab />}
        {tab === "finder"   && (
          <LeadFinderTab
            apolloOk={!!status.apollo?.configured}
            hunterOk={!!status.hunter?.configured}
            prefill={bridgePrefill}
            onPrefillConsumed={() => setBridgePrefill(null)}
          />
        )}
        {tab === "pipeline" && <PipelineTab />}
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
      {name} · {ok ? (openApi ? "open API" : "configured") : "missing key"}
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

  // Defensive: backend returns 401 JSON { error } when not authenticated, which
  // would crash .map() callers. Normalize anything non-array to [].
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

  // Per-source UX: reactive placeholder + hint so changing the dropdown
  // visibly updates the form (previously the placeholder was static, which
  // made the dropdown feel like a no-op until you clicked Pull).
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
                  title={`Open Lead Finder pre-loaded with ${j.companyName || j.boardToken || "this company"}`}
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

  // ?mine=1 returns the caller's own postings regardless of moderation
  // status, so users can see their pending submissions while only approved
  // ones land on the public board.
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

// ── LEAD FINDER TAB ────────────────────────────────────────────────────────
type Mode = "apollo-search" | "apollo-match" | "hunter-find" | "hunter-domain";

type SavedSearch = { mode: Mode; domain: string; titles?: string; firstName?: string; lastName?: string; ts: number };
const SAVED_SEARCHES_KEY = "recruiting.savedSearches.v1";

function LeadFinderTab({
  apolloOk, hunterOk, prefill, onPrefillConsumed,
}: {
  apolloOk: boolean;
  hunterOk: boolean;
  prefill?: LeadFinderPrefill | null;
  onPrefillConsumed?: () => void;
}) {
  const [mode, setMode] = useState<Mode>("apollo-search");
  const [domain, setDomain] = useState("");
  const [titles, setTitles] = useState("");
  const [firstName, setFirstName] = useState("");
  const [lastName, setLastName] = useState("");
  const [results, setResults] = useState<any[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [bulkLoading, setBulkLoading] = useState(false);
  const [bulkSummary, setBulkSummary] = useState<string | null>(null);
  const [savedSearches, setSavedSearches] = useState<SavedSearch[]>([]);
  const [bridgeBanner, setBridgeBanner] = useState<LeadFinderPrefill | null>(null);

  // Consume any bridge payload handed in from the Job Board. We DON'T
  // auto-run the search — a wrong domain guess would burn Apollo credits
  // silently. Instead we prefill, surface a confirmable banner, and let
  // the user click "Run lookup".
  useEffect(() => {
    if (!prefill) return;
    setMode("apollo-search");
    setDomain(prefill.domainHint || "");
    setTitles("");
    setFirstName("");
    setLastName("");
    setResults([]);
    setError(null);
    setBulkSummary(null);
    setBridgeBanner(prefill);
    onPrefillConsumed?.();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [prefill?.ts]);

  useEffect(() => {
    try {
      const raw = localStorage.getItem(SAVED_SEARCHES_KEY);
      if (raw) setSavedSearches(JSON.parse(raw));
    } catch {}
  }, []);

  const persistSavedSearches = (next: SavedSearch[]) => {
    setSavedSearches(next);
    try { localStorage.setItem(SAVED_SEARCHES_KEY, JSON.stringify(next)); } catch {}
  };

  const rememberSearch = () => {
    const entry: SavedSearch = { mode, domain: domain.trim(), titles, firstName, lastName, ts: Date.now() };
    if (!entry.domain) return;
    // Normalize so "Stripe.com" + "stripe.com " collapse to one entry
    const dedupKey = (s: SavedSearch) =>
      [s.mode, (s.domain || "").trim().toLowerCase(), (s.titles || "").trim().toLowerCase(), (s.firstName || "").trim().toLowerCase(), (s.lastName || "").trim().toLowerCase()].join("|");
    const next = [entry, ...savedSearches.filter((s) => dedupKey(s) !== dedupKey(entry))].slice(0, 10);
    persistSavedSearches(next);
  };

  const removeSavedSearch = (ts: number) => persistSavedSearches(savedSearches.filter((s) => s.ts !== ts));

  const loadSavedSearch = (s: SavedSearch) => {
    setMode(s.mode);
    setDomain(s.domain);
    setTitles(s.titles || "");
    setFirstName(s.firstName || "");
    setLastName(s.lastName || "");
    setResults([]); setError(null); setBulkSummary(null);
  };

  const needsKey =
    (mode.startsWith("apollo") && !apolloOk) ||
    (mode.startsWith("hunter") && !hunterOk);

  const run = async () => {
    setError(null); setResults([]); setLoading(true); setBulkSummary(null);
    try {
      let url = "", body: any = {};
      if (mode === "apollo-search")  { url = `${API_BASE}/api/recruiting/contacts/search`;        body = { domain, titles: titles.split(",").map((s) => s.trim()).filter(Boolean) }; }
      if (mode === "apollo-match")   { url = `${API_BASE}/api/recruiting/contacts/enrich`;        body = { firstName, lastName, organizationDomain: domain }; }
      if (mode === "hunter-find")    { url = `${API_BASE}/api/recruiting/contacts/find-email`;    body = { domain, firstName, lastName }; }
      if (mode === "hunter-domain")  { url = `${API_BASE}/api/recruiting/contacts/domain-search`; body = { domain, limit: 20 }; }

      const r = await fetch(url, { method: "POST", headers: apiHeaders(), body: JSON.stringify(body) });
      const j = await r.json();
      if (!r.ok) setError(j.message || j.error || `HTTP ${r.status}`);
      else {
        if (mode === "apollo-search")  setResults(j.people || []);
        if (mode === "apollo-match")   setResults(j.person ? [j.person] : []);
        if (mode === "hunter-find")    setResults(j.person?.email ? [j.person] : []);
        if (mode === "hunter-domain")  setResults(j.emails || []);
        rememberSearch();
      }
    } catch (e: any) { setError(e.message); }
    finally { setLoading(false); }
  };

  const bulkRevealAll = async () => {
    const obfuscatedRows = results
      .map((p: any, idx: number) => ({ p, idx }))
      .filter(({ p }) => p.lastNameObfuscated && p.firstName);
    if (obfuscatedRows.length === 0) return;
    if (!hunterOk) { setError("Hunter API key required for bulk reveal."); return; }
    const uniqueDomains = new Set(obfuscatedRows.map(({ p }) => (p.companyDomain || domain || "").toLowerCase()).filter(Boolean));
    if (!confirm(`Run Hunter domain-search on ${uniqueDomains.size} compan${uniqueDomains.size === 1 ? "y" : "ies"} to try to match ${obfuscatedRows.length} obfuscated row${obfuscatedRows.length === 1 ? "" : "s"} by first name? This uses ${uniqueDomains.size} Hunter search${uniqueDomains.size === 1 ? "" : "es"} from your monthly quota.`)) return;
    setBulkLoading(true); setError(null); setBulkSummary(null);
    try {
      // Send the FULL results-array index so the server can return matches keyed by it.
      const inputPeople = obfuscatedRows.map(({ p, idx }) => ({
        firstName: p.firstName,
        companyDomain: p.companyDomain || domain,
        _idx: idx,
      }));
      const r = await fetch(`${API_BASE}/api/recruiting/contacts/bulk-reveal`, {
        method: "POST", headers: apiHeaders(),
        body: JSON.stringify({ people: inputPeople }),
      });
      const j = await r.json();
      if (!r.ok) { setError(j.message || j.error || `HTTP ${r.status}`); return; }
      // Server returns matches keyed by the index in the inputPeople array (not the
      // results array). Map back through inputPeople to find the original row index.
      const matchesByOriginalIdx = new Map<number, any>();
      Object.entries(j.matches || {}).forEach(([sentIdx, person]) => {
        const original = inputPeople[Number(sentIdx)];
        if (original) matchesByOriginalIdx.set(original._idx, person);
      });
      setResults(results.map((p: any, i: number) => {
        const revealed = matchesByOriginalIdx.get(i);
        return revealed ? { ...revealed, _revealed: true } : p;
      }));
      setBulkSummary(`Hunter resolved ${j.summary.matched} of ${j.summary.total} from ${j.summary.hunterCalls} domain search${j.summary.hunterCalls === 1 ? "" : "es"}.`);
    } catch (e: any) { setError(e.message); }
    finally { setBulkLoading(false); }
  };

  const saveContact = async (p: any) => {
    const payload: any = {
      fullName: p.fullName || `${p.firstName || ""} ${p.lastName || ""}`.trim() || p.email || "Unknown",
      firstName: p.firstName, lastName: p.lastName,
      title: p.title, email: p.email, linkedinUrl: p.linkedinUrl,
      companyName: p.companyName, location: p.location,
      emailConfidence: p.confidence ?? p.emailConfidence ?? null,
      source: mode.startsWith("apollo") ? "apollo" : "hunter",
      enrichmentRaw: p,
    };
    Object.keys(payload).forEach((k) => { if (payload[k] === undefined) delete payload[k]; });
    const r = await fetch(`${API_BASE}/api/recruiting/contacts`, { method: "POST", headers: apiHeaders(), body: JSON.stringify(payload) });
    const j = await r.json().catch(() => ({}));
    if (r.ok) {
      if (j._duplicate) alert(`Already in your contacts (${j.fullName || j.email}). No duplicate created.`);
      else alert("Saved to contacts");
    } else {
      alert(`Save failed: ${j.error || r.status}`);
    }
  };

  return (
    <div>
      <div style={{ background: card, border: `1px solid ${border}`, borderRadius: 12, padding: 16, marginBottom: 16 }}>
        <div style={{ fontSize: 11, letterSpacing: "0.15em", color: gold, marginBottom: 10 }}>
          LOOKUP MODE
        </div>
        <div style={{ display: "flex", flexWrap: "wrap", gap: 6, marginBottom: 14 }}>
          {[
            { k: "apollo-search" as const, label: "Apollo · search by company (Pro tier)" },
            { k: "apollo-match"  as const, label: "Apollo · match person" },
            { k: "hunter-find"   as const, label: "Hunter · find email" },
            { k: "hunter-domain" as const, label: "Hunter · all emails @ domain" },
          ].map((m) => (
            <button key={m.k} onClick={() => setMode(m.k)} style={{
              padding: "6px 12px", borderRadius: 8, fontSize: 12,
              background: mode === m.k ? teal : "transparent",
              color: mode === m.k ? "#001310" : muted,
              border: `1px solid ${mode === m.k ? teal : border}`,
              cursor: "pointer", fontWeight: mode === m.k ? 600 : 500,
            }}>{m.label}</button>
          ))}
        </div>

        {needsKey && (
          <div style={{ padding: 10, borderRadius: 8, background: "#ef444412", border: "1px solid #ef444444", color: "#fca5a5", fontSize: 12, marginBottom: 12, display: "flex", gap: 8, alignItems: "center" }}>
            <AlertCircle size={14} /> Missing API key for this provider.
          </div>
        )}

        {bridgeBanner && (
          <div style={{
            padding: "10px 12px", borderRadius: 8, marginBottom: 12,
            background: `${teal}10`, border: `1px solid ${teal}55`,
            color: text, fontSize: 12, display: "flex", gap: 10,
            alignItems: "flex-start", justifyContent: "space-between",
          }}>
            <div style={{ flex: 1, minWidth: 0 }}>
              <div style={{ fontSize: 10, letterSpacing: "0.15em", color: teal, marginBottom: 4 }}>
                LOADED FROM JOB BOARD · {bridgeBanner.source.toUpperCase()}
              </div>
              <div style={{ color: text }}>
                Searching at <strong>{bridgeBanner.companyName}</strong>
                {bridgeBanner.jobTitle ? <> · role context: <em style={{ color: muted }}>{bridgeBanner.jobTitle}</em></> : null}
              </div>
              <div style={{ color: muted, fontSize: 11, marginTop: 4 }}>
                Domain <code style={{ color: gold }}>{bridgeBanner.domainHint || "(none inferred)"}</code> is a best-effort guess from the job board data. <strong>Verify before running</strong> — a wrong domain wastes Apollo credits.
              </div>
            </div>
            <button
              onClick={() => setBridgeBanner(null)}
              title="Dismiss"
              style={{ background: "transparent", border: "none", color: muted, fontSize: 16, cursor: "pointer", padding: "0 4px", lineHeight: 1 }}
            >×</button>
          </div>
        )}

        {mode === "apollo-search" && !needsKey && (
          <div style={{ padding: 10, borderRadius: 8, background: "#d4a84312", border: "1px solid #d4a84344", color: "#fcd97a", fontSize: 12, marginBottom: 12, display: "flex", gap: 8, alignItems: "flex-start" }}>
            <AlertCircle size={14} style={{ marginTop: 2, flexShrink: 0 }} />
            <span>
              Apollo gates bulk people-search to its Professional / Organization tiers. If your Apollo key is on a lower tier (including Basic) this call returns a clear "tier required" error — try <strong>Apollo · match person</strong> for individual lookups, or <strong>Hunter · all emails @ domain</strong> to enumerate a company.
            </span>
          </div>
        )}

        <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 10 }}>
          <input placeholder="Company domain (e.g. anthropic.com)" value={domain} onChange={(e) => setDomain(e.target.value)} style={inpStyle} />
          {mode === "apollo-search" && (
            <input placeholder="Titles (comma-sep, e.g. CTO, VP Eng)" value={titles} onChange={(e) => setTitles(e.target.value)} style={inpStyle} />
          )}
          {(mode === "apollo-match" || mode === "hunter-find") && (
            <>
              <input placeholder="First name" value={firstName} onChange={(e) => setFirstName(e.target.value)} style={inpStyle} />
              <input placeholder="Last name" value={lastName} onChange={(e) => setLastName(e.target.value)} style={inpStyle} />
            </>
          )}
        </div>

        <div style={{ marginTop: 12 }}>
          <button onClick={run} disabled={loading || needsKey || !domain.trim()} style={btnPrimary}>
            <Search size={13} /> {loading ? "Searching…" : "Run lookup"}
          </button>
        </div>

        {savedSearches.length > 0 && (
          <div style={{ marginTop: 14, paddingTop: 12, borderTop: `1px solid ${border}` }}>
            <div style={{ fontSize: 10, letterSpacing: "0.15em", color: muted, marginBottom: 8 }}>RECENT SEARCHES</div>
            <div style={{ display: "flex", flexWrap: "wrap", gap: 6 }}>
              {savedSearches.map((s) => {
                const label = `${s.mode.replace("apollo-", "A·").replace("hunter-", "H·")}  ${s.domain}${s.titles ? ` · ${s.titles}` : ""}${s.firstName ? ` · ${s.firstName}` : ""}`;
                return (
                  <div key={s.ts} style={{ display: "inline-flex", alignItems: "center", gap: 4, background: "#ffffff06", border: `1px solid ${border}`, borderRadius: 6, padding: "3px 4px 3px 8px", fontSize: 11 }}>
                    <button onClick={() => loadSavedSearch(s)} style={{ background: "none", border: "none", color: text, cursor: "pointer", fontSize: 11, padding: 0 }} title="Reload this search">
                      {label}
                    </button>
                    <button onClick={() => removeSavedSearch(s.ts)} style={{ background: "none", border: "none", color: muted, cursor: "pointer", fontSize: 12, padding: "0 4px", lineHeight: 1 }} title="Remove">×</button>
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {error && (
          <div style={{ marginTop: 12, padding: 10, borderRadius: 8, background: "#ef444412", border: "1px solid #ef444444", color: "#fca5a5", fontSize: 12 }}>
            {error}
          </div>
        )}
      </div>

      {results.length > 0 && (
        <div style={{ display: "grid", gap: 8 }}>
          {mode === "apollo-search" && (() => {
            const obfCount = results.filter((p: any) => p.lastNameObfuscated && p.firstName).length;
            return (
              <div style={{ padding: "10px 12px", borderRadius: 8, background: "#00c8a012", border: "1px solid #00c8a033", color: muted, fontSize: 11.5, display: "flex", alignItems: "center", justifyContent: "space-between", gap: 12, flexWrap: "wrap" }}>
                <span style={{ flex: 1, minWidth: 240 }}>
                  Apollo Search returns discovery records — last names obfuscated, contact details hidden. Use the bulk reveal button or switch to <strong>Apollo · match person</strong> / <strong>Hunter · find email</strong>.
                </span>
                {obfCount > 0 && (
                  <button onClick={bulkRevealAll} disabled={bulkLoading || !hunterOk} style={{ ...btnPrimary, padding: "6px 12px", fontSize: 11.5 }} title={hunterOk ? `Run Hunter find-email on all ${obfCount} obfuscated rows` : "Hunter API key required"}>
                    {bulkLoading ? "Resolving…" : `Reveal all ${obfCount} via Hunter`}
                  </button>
                )}
              </div>
            );
          })()}
          {bulkSummary && (
            <div style={{ padding: "8px 12px", borderRadius: 8, background: "#d4a84312", border: "1px solid #d4a84344", color: gold, fontSize: 11.5 }}>
              {bulkSummary}
            </div>
          )}
          {results.map((p: any, i: number) => {
            const obfuscated = !!p.lastNameObfuscated;
            const displayName = `${p.firstName || ""} ${p.lastName || ""}`.trim() || p.fullName || p.email || "Unknown";
            return (
              <div key={i} style={{ background: card, border: `1px solid ${border}`, borderRadius: 12, padding: "12px 14px", display: "flex", justifyContent: "space-between", gap: 12, alignItems: "center" }}>
                <div style={{ flex: 1, minWidth: 0 }}>
                  <div style={{ fontWeight: 600, fontSize: 14, color: text, display: "inline-flex", alignItems: "center", gap: 8 }}>
                    {displayName}
                    {obfuscated && (
                      <span style={{ fontSize: 9, fontWeight: 600, letterSpacing: "0.1em", color: gold, background: "#d4a84318", border: "1px solid #d4a84355", padding: "1px 6px", borderRadius: 4 }}>OBFUSCATED</span>
                    )}
                  </div>
                  <div style={{ fontSize: 12, color: muted, marginTop: 2 }}>
                    {[p.title, p.companyName, p.location].filter(Boolean).join(" · ")}
                  </div>
                  {p.email && (
                    <div style={{ fontSize: 11.5, marginTop: 4, fontFamily: "ui-monospace, monospace", color: teal, display: "inline-flex", alignItems: "center", gap: 6 }}>
                      <Mail size={11} /> {p.email}
                      {(p.confidence != null || p.emailConfidence != null) && (
                        <span style={{ color: muted, fontSize: 10 }}>· {p.confidence ?? p.emailConfidence}% confidence</span>
                      )}
                    </div>
                  )}
                  {/* LinkedIn handling:
                        - If we have a real linkedin URL (from Apollo match
                          or Hunter reveal), render a verified-link badge.
                        - Otherwise, for obfuscated rows we offer an HONEST
                          deep-link to LinkedIn's people search — we never
                          claim to "have" the profile, only that we can
                          help the user search for it. */}
                  {p.linkedinUrl ? (
                    <div style={{ fontSize: 11.5, marginTop: 4, display: "inline-flex", alignItems: "center", gap: 6 }}>
                      <a
                        href={p.linkedinUrl}
                        target="_blank"
                        rel="noreferrer"
                        style={{ color: "#7cc4ff", textDecoration: "none", display: "inline-flex", alignItems: "center", gap: 4 }}
                        title="Open verified LinkedIn profile"
                      >
                        <ExternalLink size={11} /> LinkedIn profile
                      </a>
                      <span style={{ color: muted, fontSize: 10 }}>· verified</span>
                    </div>
                  ) : obfuscated && p.firstName && p.companyName ? (
                    (() => {
                      const url = linkedInSearchUrl(p.firstName, p.companyName, p.title);
                      if (!url) return null;
                      return (
                        <div style={{ fontSize: 11.5, marginTop: 4, display: "inline-flex", alignItems: "center", gap: 6 }}>
                          <a
                            href={url}
                            target="_blank"
                            rel="noreferrer"
                            style={{ color: muted, textDecoration: "none", display: "inline-flex", alignItems: "center", gap: 4 }}
                            title="Pre-filled LinkedIn people search — manual confirmation required (Apollo Search does not return LinkedIn URLs for obfuscated discovery rows)."
                          >
                            <ExternalLink size={11} /> Search on LinkedIn
                          </a>
                          <span style={{ color: muted, fontSize: 10 }}>· unverified</span>
                        </div>
                      );
                    })()
                  ) : null}
                  {obfuscated && (
                    <div style={{ marginTop: 6, display: "flex", flexWrap: "wrap", gap: 6, fontSize: 10 }}>
                      {p.hasEmail        && <span style={{ color: muted, background: "#ffffff08", border: `1px solid ${border}`, padding: "2px 6px", borderRadius: 4 }}>📧 email available</span>}
                      {p.hasDirectPhone  && <span style={{ color: muted, background: "#ffffff08", border: `1px solid ${border}`, padding: "2px 6px", borderRadius: 4 }}>☎️ direct phone available</span>}
                      {p.hasLocation     && <span style={{ color: muted, background: "#ffffff08", border: `1px solid ${border}`, padding: "2px 6px", borderRadius: 4 }}>📍 location available</span>}
                    </div>
                  )}
                </div>
                {!obfuscated ? (
                  <button onClick={() => saveContact(p)} style={{ ...btnSecondary, flex: "0 0 auto" }}>Save contact</button>
                ) : (
                  <button
                    onClick={() => { setMode("hunter-domain"); setDomain((p.companyDomain || domain || "").toString()); setResults([]); }}
                    style={{ ...btnSecondary, flex: "0 0 auto" }}
                    title="Switch to Hunter domain-search to enumerate every email at this company (Hunter requires last names that Apollo redacts, so per-person lookup isn't possible — this is the closest viable path)."
                  >
                    Search company emails
                  </button>
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}

// ── PIPELINE TAB ───────────────────────────────────────────────────────────
const STAGES = ["new", "contacted", "qualified", "interview", "offer", "hired", "rejected"];

function csvEscape(v: any): string {
  if (v == null) return "";
  const s = String(v);
  return /[",\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}

function downloadCSV(filename: string, headers: string[], rows: any[][]) {
  const body = [headers, ...rows].map((r) => r.map(csvEscape).join(",")).join("\n");
  const blob = new Blob([body], { type: "text/csv;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url; a.download = filename;
  document.body.appendChild(a); a.click();
  document.body.removeChild(a); URL.revokeObjectURL(url);
}

function PipelineTab() {
  const [rows, setRows] = useState<any[]>([]);
  const [contacts, setContacts] = useState<any[]>([]);
  const [showForm, setShowForm] = useState(false);
  const [form, setForm] = useState({ contactId: "", stage: "new", ownerEmail: "" });
  const [draggingId, setDraggingId] = useState<number | null>(null);
  const [dragOverStage, setDragOverStage] = useState<string | null>(null);
  const [announce, setAnnounce] = useState("");

  const reload = () => {
    fetch(`${API_BASE}/api/recruiting/pipeline`, { headers: apiHeaders() }).then((r) => r.json()).then((d) => setRows(Array.isArray(d) ? d : [])).catch(() => {});
    fetch(`${API_BASE}/api/recruiting/contacts`, { headers: apiHeaders() }).then((r) => r.json()).then((d) => setContacts(Array.isArray(d) ? d : [])).catch(() => {});
  };
  useEffect(() => { reload(); }, []);

  const grouped: Record<string, any[]> = Object.fromEntries(STAGES.map((s) => [s, []]));
  rows.forEach((r) => { (grouped[r.stage] || (grouped[r.stage] = [])).push(r); });

  const submit = async () => {
    if (!form.contactId) return;
    const r = await fetch(`${API_BASE}/api/recruiting/pipeline`, {
      method: "POST", headers: apiHeaders(),
      body: JSON.stringify({
        contactId: Number(form.contactId), stage: form.stage,
        ownerEmail: form.ownerEmail || undefined,
      }),
    });
    if (r.ok) { setShowForm(false); setForm({ contactId: "", stage: "new", ownerEmail: "" }); reload(); }
    else alert("Failed to add to pipeline");
  };

  const setStage = async (id: number, stage: string) => {
    // Optimistic update — restore from server on failure.
    const prev = rows;
    const row = rows.find((x) => x.id === id);
    setRows(rows.map((r) => (r.id === id ? { ...r, stage } : r)));
    if (row) setAnnounce(`Moved ${row.contactName || "candidate"} to ${stage}`);
    const r = await fetch(`${API_BASE}/api/recruiting/pipeline/${id}`, {
      method: "PATCH", headers: apiHeaders(),
      body: JSON.stringify({ stage }),
    });
    if (!r.ok) { setRows(prev); setAnnounce(`Stage change failed`); alert("Stage change failed"); }
    else reload();
  };

  const moveByOffset = (id: number, currentStage: string, offset: number) => {
    const cur = STAGES.indexOf(currentStage);
    const next = STAGES[Math.max(0, Math.min(STAGES.length - 1, cur + offset))];
    if (next && next !== currentStage) setStage(id, next);
  };

  const exportCSV = () => {
    if (rows.length === 0) { alert("No pipeline rows to export."); return; }
    const ts = new Date().toISOString().slice(0, 10);
    downloadCSV(
      `recruiting-pipeline-${ts}.csv`,
      ["id", "contactName", "title", "company", "email", "stage", "ownerEmail", "lastActivityAt"],
      rows.map((r) => [r.id, r.contactName, r.contactTitle, r.contactCompany, r.contactEmail, r.stage, r.ownerEmail, r.lastActivityAt]),
    );
  };

  return (
    <div>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 12, gap: 8, flexWrap: "wrap" }}>
        <div style={{ fontSize: 12, color: muted }}>{rows.length} candidates in pipeline · {contacts.length} contacts available · drag cards between columns to change stage</div>
        <div style={{ display: "flex", gap: 8 }}>
          <button onClick={exportCSV} style={btnSecondary} disabled={rows.length === 0} title="Download pipeline as CSV">Export CSV</button>
          <button onClick={() => setShowForm(!showForm)} style={btnPrimary}><Plus size={13} /> Add to pipeline</button>
        </div>
      </div>

      {showForm && (
        <div style={{ background: card, border: `1px solid ${border}`, borderRadius: 12, padding: 14, marginBottom: 14, display: "grid", gap: 8 }}>
          <select value={form.contactId} onChange={(e) => setForm({ ...form, contactId: e.target.value })} style={selStyle}>
            <option value="">Select contact…</option>
            {contacts.map((c: any) => (
              <option key={c.id} value={c.id}>
                {c.fullName} {c.companyName ? `· ${c.companyName}` : ""}
              </option>
            ))}
          </select>
          <select value={form.stage} onChange={(e) => setForm({ ...form, stage: e.target.value })} style={selStyle}>
            {STAGES.map((s) => <option key={s} value={s}>{s}</option>)}
          </select>
          <input placeholder="Owner email (optional)" value={form.ownerEmail} onChange={(e) => setForm({ ...form, ownerEmail: e.target.value })} style={inpStyle} />
          <button onClick={submit} style={btnPrimary} disabled={!form.contactId}>Add</button>
        </div>
      )}

      {/* Live region for assistive tech: announces stage changes triggered by
          drag, keyboard, or the per-card select. Visually hidden. */}
      <div aria-live="polite" aria-atomic="true" style={{ position: "absolute", width: 1, height: 1, padding: 0, margin: -1, overflow: "hidden", clip: "rect(0,0,0,0)", whiteSpace: "nowrap", border: 0 }}>
        {announce}
      </div>

      <div role="list" aria-label="Pipeline stages" style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(220px, 1fr))", gap: 10 }}>
        {STAGES.map((stage, stageIdx) => {
          const isDropTarget = dragOverStage === stage;
          const stageCount = (grouped[stage] || []).length;
          return (
            <div
              key={stage}
              role="listitem"
              aria-label={`${stage} column, ${stageCount} candidate${stageCount === 1 ? "" : "s"}. Drop target.`}
              onDragOver={(e) => { e.preventDefault(); e.dataTransfer.dropEffect = "move"; if (dragOverStage !== stage) setDragOverStage(stage); }}
              onDragLeave={(e) => { if (e.currentTarget === e.target) setDragOverStage(null); }}
              onDrop={(e) => {
                e.preventDefault();
                const idStr = e.dataTransfer.getData("text/plain");
                const id = Number(idStr);
                setDragOverStage(null); setDraggingId(null);
                if (!id) return;
                const row = rows.find((r) => r.id === id);
                if (row && row.stage !== stage) setStage(id, stage);
              }}
              style={{
                background: isDropTarget ? "#00c8a008" : card,
                border: `1px solid ${isDropTarget ? teal : border}`,
                borderRadius: 12, padding: 12, minHeight: 200,
                transition: "border-color 120ms, background 120ms",
              }}
            >
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "baseline", marginBottom: 10 }}>
                <div style={{
                  fontSize: 11, fontFamily: "ui-monospace, monospace", letterSpacing: "1px",
                  color: stage === "hired" ? teal : (stage === "rejected" ? muted : gold),
                }}>{stage.toUpperCase()}</div>
                <div style={{ fontSize: 11, color: muted }}>{stageCount}</div>
              </div>
              <div style={{ display: "grid", gap: 8 }}>
                {(grouped[stage] || []).map((r: any) => {
                  const canMoveLeft = stageIdx > 0;
                  const canMoveRight = stageIdx < STAGES.length - 1;
                  return (
                    <div
                      key={r.id}
                      draggable
                      role="group"
                      tabIndex={0}
                      aria-label={`${r.contactName || "Candidate"}, ${r.contactTitle || "no title"}, ${r.contactCompany || "no company"}, currently in ${stage}. Use left and right arrow keys or the stage menu to move.`}
                      onDragStart={(e) => { e.dataTransfer.setData("text/plain", String(r.id)); e.dataTransfer.effectAllowed = "move"; setDraggingId(r.id); }}
                      onDragEnd={() => { setDraggingId(null); setDragOverStage(null); }}
                      onKeyDown={(e) => {
                        if (e.key === "ArrowLeft")  { e.preventDefault(); moveByOffset(r.id, r.stage, -1); }
                        if (e.key === "ArrowRight") { e.preventDefault(); moveByOffset(r.id, r.stage, +1); }
                      }}
                      style={{
                        background: bg,
                        border: `1px solid ${border}`,
                        borderRadius: 8, padding: 10,
                        cursor: "grab",
                        opacity: draggingId === r.id ? 0.45 : 1,
                        userSelect: "none",
                        outline: "none",
                      }}
                      onFocus={(e) => { e.currentTarget.style.boxShadow = `0 0 0 2px ${teal}`; }}
                      onBlur={(e) => { e.currentTarget.style.boxShadow = "none"; }}
                    >
                      <div style={{ fontSize: 12.5, fontWeight: 600 }}>{r.contactName}</div>
                      <div style={{ fontSize: 11, color: muted, marginTop: 2 }}>
                        {[r.contactTitle, r.contactCompany].filter(Boolean).join(" · ")}
                      </div>
                      <div style={{ display: "flex", gap: 4, marginTop: 6, alignItems: "center" }}>
                        <button
                          onClick={() => moveByOffset(r.id, r.stage, -1)}
                          disabled={!canMoveLeft}
                          aria-label={`Move ${r.contactName || "candidate"} to previous stage (${canMoveLeft ? STAGES[stageIdx - 1] : "none"})`}
                          style={{ ...btnSecondary, padding: "2px 6px", fontSize: 11, opacity: canMoveLeft ? 1 : 0.3 }}
                          title="Previous stage (← key)"
                        >‹</button>
                        <select
                          value={r.stage}
                          onChange={(e) => setStage(r.id, e.target.value)}
                          aria-label={`Stage for ${r.contactName || "candidate"}`}
                          style={{ ...selStyle, fontSize: 11, padding: "4px 6px", flex: 1 }}
                        >
                          {STAGES.map((s) => <option key={s} value={s}>{s}</option>)}
                        </select>
                        <button
                          onClick={() => moveByOffset(r.id, r.stage, +1)}
                          disabled={!canMoveRight}
                          aria-label={`Move ${r.contactName || "candidate"} to next stage (${canMoveRight ? STAGES[stageIdx + 1] : "none"})`}
                          style={{ ...btnSecondary, padding: "2px 6px", fontSize: 11, opacity: canMoveRight ? 1 : 0.3 }}
                          title="Next stage (→ key)"
                        >›</button>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}

const inpStyle: CSSProperties = {
  padding: "8px 10px", borderRadius: 8, border: `1px solid ${border}`,
  background: bg, color: text, fontSize: 13, outline: "none",
};
const selStyle: CSSProperties = { ...inpStyle, cursor: "pointer" };
const btnPrimary: CSSProperties = {
  display: "inline-flex", alignItems: "center", gap: 6,
  padding: "8px 14px", borderRadius: 8,
  background: teal, color: "#001310", border: "none",
  fontWeight: 600, fontSize: 12.5, cursor: "pointer",
};
const btnSecondary: CSSProperties = {
  display: "inline-flex", alignItems: "center", gap: 6,
  padding: "8px 14px", borderRadius: 8,
  background: "transparent", color: text, border: `1px solid ${border}`,
  fontWeight: 600, fontSize: 12.5, cursor: "pointer",
};
