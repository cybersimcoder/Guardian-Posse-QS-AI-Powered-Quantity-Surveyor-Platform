import { useEffect, useState } from "react";
import { Search, Mail, AlertCircle, ExternalLink, Sparkles } from "lucide-react";
import { useLocation } from "wouter";
import { AppLayout } from "@/components/layout/AppLayout";
import { API_BASE, recruitingHeaders as apiHeaders } from "@/lib/recruitingApi";
import {
  teal, gold, bg, card, border, muted, text,
  inpStyle, btnPrimary, btnSecondary,
  linkedInSearchUrl, FINDER_PREFILL_KEY, MOODBOARD_PREFILL_KEY,
  type LeadFinderPrefill, type MoodBoardPrefill,
} from "@/lib/jobsShared";

type Mode = "apollo-search" | "apollo-match" | "hunter-find" | "hunter-domain";
type SavedSearch = { mode: Mode; domain: string; titles?: string; firstName?: string; lastName?: string; ts: number };
const SAVED_SEARCHES_KEY = "recruiting.savedSearches.v1";

export default function FinderPage() {
  return <AppLayout><LeadFinder /></AppLayout>;
}

function LeadFinder() {
  const [, navigate] = useLocation();
  const [apolloOk, setApolloOk] = useState(false);
  const [hunterOk, setHunterOk] = useState(false);
  // Per-user Hunter credit balance. Fetched on mount and refreshed after each
  // call that returns a `quota` payload. `null` until we hear back; we
  // intentionally don't block the UI on this — it's an informational pill.
  const [hunterQuota, setHunterQuota] = useState<{
    used: number; cap: number; remaining: number; unlimited: boolean; tier: string;
    periodMonth: string; resetsAt: string;
  } | null>(null);
  // Default to Hunter find-email so the page doesn't open with the Apollo
  // tier-warning banner. Users can still pick Apollo modes from the chip row.
  const [mode, setMode] = useState<Mode>("hunter-find");
  const [domain, setDomain] = useState("");
  const [titles, setTitles] = useState("");
  const [firstName, setFirstName] = useState("");
  const [lastName, setLastName] = useState("");
  const [results, setResults] = useState<any[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [bulkLoading, setBulkLoading] = useState(false);
  const [bulkSummary, setBulkSummary] = useState<string | null>(null);
  // Per-row diagnostic from the most recent bulk-reveal. Lets the UI tell
  // the user exactly why a row stayed obfuscated (Hunter has no emails at
  // domain X, or has emails but none with first name Y) so they can decide
  // whether to keep, retry, or drop it — instead of culling blind.
  const [rowReasons, setRowReasons] = useState<Record<number, string>>({});
  const [domainStats, setDomainStats] = useState<Array<{
    domain: string; ok: boolean; emailsFound: number; matched: number;
    pagesFetched: number; rosterTotal: number | null;
    unmatchedFirstNames: string[]; error?: string;
  }>>([]);
  const [savedSearches, setSavedSearches] = useState<SavedSearch[]>([]);
  const [bridgeBanner, setBridgeBanner] = useState<LeadFinderPrefill | null>(null);

  // Probe API key configuration once on mount.
  useEffect(() => {
    fetch(`${API_BASE}/api/recruiting/integrations/status`)
      .then((r) => r.json())
      .then((s) => { setApolloOk(!!s?.apollo?.configured); setHunterOk(!!s?.hunter?.configured); })
      .catch(() => {});
  }, []);

  // Fetch Hunter quota for the current user. Uses recruitingHeaders so the
  // guest session UUID + any signed-in JWT both reach the server (otherwise
  // ownerOf(req) returns null and we'd silently 401). Silent on 401 — the
  // pill simply doesn't render in that case.
  const refreshHunterQuota = async () => {
    try {
      const r = await fetch(`${API_BASE}/api/recruiting/hunter/quota`, {
        headers: apiHeaders(),
        credentials: "include",
      });
      if (!r.ok) return;
      const j = await r.json();
      if (j?.quota) setHunterQuota(j.quota);
    } catch { /* informational pill — failures are non-fatal */ }
  };
  useEffect(() => {
    let cancelled = false;
    (async () => { if (!cancelled) await refreshHunterQuota(); })();
    return () => { cancelled = true; };
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Consume sessionStorage prefill from public Jobs page (Find people CTA).
  // We DON'T auto-run the search — a wrong domain guess would burn Apollo
  // credits silently. Prefill the form, surface a confirmable banner, and
  // let the user click "Run lookup".
  useEffect(() => {
    try {
      const raw = sessionStorage.getItem(FINDER_PREFILL_KEY);
      if (!raw) return;
      sessionStorage.removeItem(FINDER_PREFILL_KEY);
      const p: LeadFinderPrefill = JSON.parse(raw);
      if (!p || typeof p !== "object" || !p.ts) return;
      // Job-board bridge only carries a company/domain hint — no person name —
      // so jump into Hunter domain-search (enumerate everyone @ domain) rather
      // than Apollo's Pro-tier-gated company search.
      setMode("hunter-domain");
      setDomain(p.domainHint || "");
      setTitles(""); setFirstName(""); setLastName("");
      setResults([]); setError(null); setBulkSummary(null);
      setBridgeBanner(p);
    } catch { /* malformed payload — ignore */ }
  }, []);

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
      // Pull quota from EVERY response that carries it — both success and
      // 429-quota-exhausted bodies surface `{ quota }`, so the pill always
      // reflects the latest server-side balance even when the call failed.
      if (j?.quota) setHunterQuota(j.quota);
      if (!r.ok) {
        // For Hunter upstream errors the api-server now surfaces the parsed
        // upstream payload — show id + details + remediation hint so the
        // operator can tell "bad key" from "quota exhausted" from "rate limit".
        if (j.error === "hunter_upstream_error") {
          const u = j.upstream || {};
          const parts = [`Hunter ${j.status ?? r.status}`];
          if (u.id) parts.push(u.id);
          if (u.details) parts.push(`— ${u.details}`);
          if (j.hint) parts.push(`\n${j.hint}`);
          setError(parts.join(" "));
        } else if (j.error === "hunter_credits_exhausted") {
          setError(j.message || "Hunter monthly quota reached.");
        } else {
          setError(j.message || j.error || `HTTP ${r.status}`);
        }
      }
      else {
        if (mode === "apollo-search")  setResults(j.people || []);
        if (mode === "apollo-match")   setResults(j.person ? [j.person] : []);
        if (mode === "hunter-find")    setResults(j.person?.email ? [j.person] : []);
        if (mode === "hunter-domain")  setResults(j.emails || []);
        rememberSearch();
        // Defensive refresh in case the response omitted `quota` (e.g.
        // future Apollo-mode change shares this branch).
        if (mode.startsWith("hunter") && !j?.quota) refreshHunterQuota();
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
    setRowReasons({}); setDomainStats([]);
    try {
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
      if (j?.quota) setHunterQuota(j.quota);
      if (!r.ok) {
        setError(j.error === "hunter_credits_exhausted"
          ? (j.message || "Hunter monthly quota reached.")
          : (j.message || j.error || `HTTP ${r.status}`));
        return;
      }
      const matchesByOriginalIdx = new Map<number, any>();
      Object.entries(j.matches || {}).forEach(([sentIdx, person]) => {
        const original = inputPeople[Number(sentIdx)];
        if (original) matchesByOriginalIdx.set(original._idx, person);
      });
      // Server returns rowReasons keyed by the index we *sent* it. Remap to
      // the original result index so we can attach a hint to each card.
      const reasonsByOriginalIdx: Record<number, string> = {};
      Object.entries(j.rowReasons || {}).forEach(([sentIdx, reason]) => {
        const original = inputPeople[Number(sentIdx)];
        if (original && typeof reason === "string") reasonsByOriginalIdx[original._idx] = reason;
      });
      setRowReasons(reasonsByOriginalIdx);
      setDomainStats(Array.isArray(j.domainStats) ? j.domainStats : []);
      setResults(results.map((p: any, i: number) => {
        const revealed = matchesByOriginalIdx.get(i);
        return revealed ? { ...revealed, _revealed: true } : p;
      }));
      const s = j.summary || {};
      const callsLabel = s.hunterCalls === 1 ? "1 Hunter call" : `${s.hunterCalls} Hunter calls`;
      const domainsLabel = s.domainsSearched === 1 ? "1 company" : `${s.domainsSearched} companies`;
      setBulkSummary(`Hunter resolved ${s.matched} of ${s.total} — across ${domainsLabel} (${callsLabel}). Unmatched rows now show why below; keep them and try LinkedIn search before deleting.`);
    } catch (e: any) { setError(e.message); }
    finally { setBulkLoading(false); }
  };

  // Bridge to /app/mood-boards: stash a small payload that the MoodBoards
  // page picks up on mount and auto-fires /generate against. Mirrors the
  // FINDER_PREFILL_KEY pattern so the two bridges behave identically.
  const createMoodBoard = (p: any) => {
    const companyName = String(p.companyName || "").trim();
    if (!companyName) {
      alert("This row has no company name — can't build a mood board without one.");
      return;
    }
    const domainHint = String(p.companyDomain || domain || "").trim().toLowerCase();
    const payload: MoodBoardPrefill = {
      companyName,
      domain: domainHint || undefined,
      source: "finder",
      ts: Date.now(),
    };
    try { sessionStorage.setItem(MOODBOARD_PREFILL_KEY, JSON.stringify(payload)); } catch {}
    navigate("/app/mood-boards");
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
    <div style={{ background: bg, color: text, padding: 0, minHeight: "100%" }}>
      <div style={{ marginBottom: 16 }}>
        <div style={{ fontSize: 11, letterSpacing: "0.2em", color: teal, marginBottom: 6 }}>LEAD FINDER</div>
        <h1 style={{ fontFamily: "'Cormorant Garamond', serif", fontSize: 28, fontWeight: 500, margin: 0 }}>
          Apollo &amp; Hunter person enrichment
        </h1>
      </div>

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

        {hunterQuota && mode.startsWith("hunter") && (() => {
          const q = hunterQuota;
          const danger = !q.unlimited && q.remaining <= 5;
          const warn = !q.unlimited && !danger && q.remaining <= Math.max(10, Math.floor((q.cap ?? 0) * 0.2));
          const bg = danger ? "#ef444412" : warn ? "#f59e0b12" : "#10b98112";
          const bd = danger ? "#ef444444" : warn ? "#f59e0b44" : "#10b98144";
          const fg = danger ? "#fca5a5" : warn ? "#fbbf24" : "#6ee7b7";
          return (
            <div style={{ padding: "8px 12px", borderRadius: 8, background: bg, border: `1px solid ${bd}`, color: fg, fontSize: 12, marginBottom: 12, display: "flex", gap: 10, alignItems: "center", justifyContent: "space-between" }}>
              <span>
                Hunter credits this month —{" "}
                <strong>
                  {q.unlimited ? "unlimited (admin)" : `${q.remaining} / ${q.cap} remaining`}
                </strong>
                {!q.unlimited && q.resetsAt && (
                  <span style={{ opacity: 0.7 }}> · resets {q.resetsAt.slice(0, 10)} UTC</span>
                )}
              </span>
              <span style={{ opacity: 0.6, fontSize: 11 }}>tier: {q.tier}</span>
            </div>
          );
        })()}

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
          <div style={{ padding: 10, borderRadius: 8, background: "#f2a90012", border: "1px solid #f2a90044", color: "#fcd97a", fontSize: 12, marginBottom: 12, display: "flex", gap: 8, alignItems: "flex-start" }}>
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
              <div style={{ padding: "10px 12px", borderRadius: 8, background: "#00e5ff12", border: "1px solid #00e5ff33", color: muted, fontSize: 11.5, display: "flex", alignItems: "center", justifyContent: "space-between", gap: 12, flexWrap: "wrap" }}>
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
            <div style={{ padding: "8px 12px", borderRadius: 8, background: "#f2a90012", border: "1px solid #f2a90044", color: gold, fontSize: 11.5 }}>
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
                      <span style={{ fontSize: 9, fontWeight: 600, letterSpacing: "0.1em", color: gold, background: "#f2a90018", border: "1px solid #f2a90055", padding: "1px 6px", borderRadius: 4 }}>OBFUSCATED</span>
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
                  {p.linkedinUrl ? (
                    <div style={{ fontSize: 11.5, marginTop: 4, display: "inline-flex", alignItems: "center", gap: 6 }}>
                      <a href={p.linkedinUrl} target="_blank" rel="noreferrer" style={{ color: "#7cc4ff", textDecoration: "none", display: "inline-flex", alignItems: "center", gap: 4 }} title="Open verified LinkedIn profile">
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
                          <a href={url} target="_blank" rel="noreferrer" style={{ color: muted, textDecoration: "none", display: "inline-flex", alignItems: "center", gap: 4 }} title="Pre-filled LinkedIn people search — manual confirmation required (Apollo Search does not return LinkedIn URLs for obfuscated discovery rows).">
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
                  {/* Per-row Hunter diagnostic: only shown for obfuscated rows
                      the most recent bulk-reveal couldn't resolve. Replaces
                      the prior silent drop that led the user to delete 60+
                      contacts they shouldn't have. */}
                  {obfuscated && rowReasons[i] && rowReasons[i] !== "matched" && (() => {
                    const reason = rowReasons[i];
                    const dom = String(p.companyDomain || domain || "").toLowerCase();
                    const stat = domainStats.find((s) => s.domain === dom);
                    const text = reason === "no_emails_at_domain"
                      ? `Hunter has no indexed emails for ${dom || "this company"}. Try the LinkedIn search above, or use Apollo · match person if you have first + last.`
                      : reason === "first_name_not_in_roster"
                        ? `Hunter found ${stat?.emailsFound ?? "some"} emails at ${dom || "this company"}${stat?.pagesFetched ? ` (${stat.pagesFetched} page${stat.pagesFetched === 1 ? "" : "s"})` : ""} but none named “${p.firstName}”. They may not have a published address, or use a personal-domain alias.`
                        : reason === "domain_search_failed"
                          ? `Hunter request failed for ${dom || "this company"}${stat?.error ? ` (${stat.error})` : ""}. Safe to retry later — your quota wasn't charged.`
                          : reason === "no_domain_or_first_name"
                            ? `Apollo didn't return a company domain for this row, so Hunter can't be queried.`
                            : null;
                    if (!text) return null;
                    return (
                      <div style={{ marginTop: 6, padding: "6px 8px", borderRadius: 6, background: "#f2a90010", border: "1px solid #f2a90033", color: muted, fontSize: 10.5, lineHeight: 1.35 }}>
                        <span style={{ color: gold, fontWeight: 600, marginRight: 6 }}>Hunter:</span>{text}
                      </div>
                    );
                  })()}
                </div>
                <div style={{ display: "flex", gap: 6, flex: "0 0 auto", flexWrap: "wrap", justifyContent: "flex-end" }}>
                  {!obfuscated ? (
                    <button onClick={() => saveContact(p)} style={{ ...btnSecondary }}>Save contact</button>
                  ) : (
                    <button
                      onClick={() => { setMode("hunter-domain"); setDomain((p.companyDomain || domain || "").toString()); setResults([]); }}
                      style={{ ...btnSecondary }}
                      title="Switch to Hunter domain-search to enumerate every email at this company (Hunter requires last names that Apollo redacts, so per-person lookup isn't possible — this is the closest viable path)."
                    >
                      Search company emails
                    </button>
                  )}
                  {p.companyName && (
                    <button
                      onClick={() => createMoodBoard(p)}
                      style={{ ...btnPrimary, background: `${teal}22`, color: teal, border: `1px solid ${teal}55`, padding: "8px 12px" }}
                      title="Generate a persistent BDM brief for this company — Gemini synthesis, decision makers, and homepage mood. Refreshes if one already exists."
                    >
                      <Sparkles size={11} /> Create mood board
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
