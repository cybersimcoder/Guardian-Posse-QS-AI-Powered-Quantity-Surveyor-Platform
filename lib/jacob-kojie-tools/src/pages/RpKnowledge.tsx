// ─── Radiation Protection knowledge base — /rp ──────────────────────────────
//
// Single-page reader for ingested RP regulations. Three concurrent surfaces:
//
//   1. Glossary search  — type a term, get the definition + source citation.
//      The hot path: an RCT in the field types "DAC" and gets back the
//      expansion + the full P121 §9.1 definition + a click-through to the
//      surrounding section.
//
//   2. Full-text search — Postgres tsvector across every section body.
//      Returns ranked snippets with <mark> highlighting (rendered as-is
//      from the ts_headline output).
//
//   3. TOC browse — left rail lists every section in document order so you
//      can read a chapter end-to-end without searching.
//
// Doc selector at the top — when the corpus grows (DOE-O 458.1, 10 CFR 835,
// MARSSIM…) the same UI surfaces them all without code changes.

import React, { useEffect, useMemo, useState } from "react";
import { BookOpen, Search, Library, Loader2, ExternalLink, Workflow } from "lucide-react";
import SiteMeta from "@/components/SiteMeta";
import { trackCalcUse } from "@/lib/calcTrack";
import RpScenarioEngine from "@/components/RpScenarioEngine";

const API_BASE = () => `${window.location.origin}${import.meta.env.PROD ? "/api" : "/api-server/api"}`;

interface RpDoc {
  id: number;
  slug: string;
  title: string;
  docNumber: string | null;
  revision: string | null;
  effectiveDate: string | null;
  sourceOrg: string | null;
  sourceUrl: string | null;
  pageCount: number | null;
  ingestedAt: string;
}

interface RpSectionMeta {
  sectionId: string;
  title: string;
  headingPath: string[];
  orderIdx: number;
}

interface RpSection {
  id: number;
  docId: number;
  sectionId: string;
  headingPath: string[];
  title: string;
  body: string;
  orderIdx: number;
}

interface RpGlossaryEntry {
  id: number;
  docId: number;
  term: string;
  definition: string;
  kind: "definition" | "acronym";
  sourceSection: string | null;
}

interface RpSearchHit {
  section_id: string;
  title: string;
  heading_path: string[];
  doc_slug: string;
  doc_number: string | null;
  rank: number;
  snippet: string;
}

// Tokenise a ts_headline snippet that uses non-HTML highlight sentinels
// (⟦HL⟧ … ⟦/HL⟧). Returns an array of React-safe tokens so the renderer
// can interpolate <mark> elements without ever touching innerHTML —
// closes the XSS path that <span dangerouslySetInnerHTML> would open.
function renderSnippet(snippet: string): React.ReactNode[] {
  if (!snippet) return [];
  const parts = snippet.split(/(⟦HL⟧[\s\S]*?⟦\/HL⟧)/g);
  return parts.filter(Boolean).map((part, i) => {
    const m = part.match(/^⟦HL⟧([\s\S]*?)⟦\/HL⟧$/);
    if (m) return <mark key={i}>{m[1]}</mark>;
    return <span key={i}>{part}</span>;
  });
}

type Tab = "scenario" | "glossary" | "search" | "browse";

export default function RpKnowledge() {
  useEffect(() => { trackCalcUse("rp-knowledge"); }, []);

  const [docs, setDocs]               = useState<RpDoc[]>([]);
  const [docSlug, setDocSlug]         = useState<string>("");
  const [sections, setSections]       = useState<RpSectionMeta[]>([]);
  const [activeSection, setActiveSec] = useState<RpSection | null>(null);
  const [tab, setTab]                 = useState<Tab>("scenario");
  const [loadingDocs, setLoadingDocs] = useState(true);
  const [docError, setDocError]       = useState<string | null>(null);

  // Glossary state
  const [glossaryQ, setGlossaryQ]         = useState("");
  const [glossaryKind, setGlossaryKind]   = useState<"" | "definition" | "acronym">("");
  const [glossaryHits, setGlossaryHits]   = useState<RpGlossaryEntry[]>([]);
  const [glossaryLoading, setGlossaryLoading] = useState(false);

  // Full-text search state
  const [searchQ, setSearchQ]             = useState("");
  const [searchHits, setSearchHits]       = useState<RpSearchHit[]>([]);
  const [searchLoading, setSearchLoading] = useState(false);
  const [searchError, setSearchError]     = useState<string | null>(null);

  // ── Doc list (on mount) ──────────────────────────────────────────────────
  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const r = await fetch(`${API_BASE()}/rp/docs`);
        if (!r.ok) throw new Error(`HTTP ${r.status}`);
        const data = await r.json();
        if (cancelled) return;
        setDocs(data.docs ?? []);
        if (data.docs?.length && !docSlug) setDocSlug(data.docs[0].slug);
      } catch (err: any) {
        if (!cancelled) setDocError(err?.message ?? "Failed to load corpus");
      } finally {
        if (!cancelled) setLoadingDocs(false);
      }
    })();
    return () => { cancelled = true; };
  }, []);

  // ── Section TOC when doc changes ────────────────────────────────────────
  useEffect(() => {
    if (!docSlug) { setSections([]); return; }
    let cancelled = false;
    (async () => {
      try {
        const r = await fetch(`${API_BASE()}/rp/docs/${encodeURIComponent(docSlug)}/sections`);
        if (!r.ok) throw new Error(`HTTP ${r.status}`);
        const data = await r.json();
        if (!cancelled) setSections(data.sections ?? []);
      } catch {
        if (!cancelled) setSections([]);
      }
    })();
    return () => { cancelled = true; };
  }, [docSlug]);

  // ── Glossary: debounced search as user types ────────────────────────────
  useEffect(() => {
    if (tab !== "glossary") return;
    const handle = setTimeout(async () => {
      setGlossaryLoading(true);
      try {
        const params = new URLSearchParams();
        if (glossaryQ.trim())   params.set("q", glossaryQ.trim());
        if (docSlug)            params.set("doc", docSlug);
        if (glossaryKind)       params.set("kind", glossaryKind);
        params.set("limit", "60");
        const r = await fetch(`${API_BASE()}/rp/glossary?${params}`);
        const data = r.ok ? await r.json() : { results: [] };
        setGlossaryHits(data.results ?? []);
      } finally {
        setGlossaryLoading(false);
      }
    }, 220);
    return () => clearTimeout(handle);
  }, [glossaryQ, glossaryKind, docSlug, tab]);

  // ── Full-text search (explicit submit, not debounced — heavier query) ───
  async function runSearch(queryOverride?: string) {
    const q = (queryOverride ?? searchQ).trim();
    if (!q) { setSearchHits([]); setSearchError(null); return; }
    setSearchLoading(true);
    setSearchError(null);
    try {
      const params = new URLSearchParams({ q, limit: "20" });
      if (docSlug) params.set("doc", docSlug);
      const r = await fetch(`${API_BASE()}/rp/search?${params}`);
      if (!r.ok) {
        const txt = await r.text().catch(() => "");
        throw new Error(txt || `Search failed (${r.status})`);
      }
      const data = await r.json();
      setSearchHits(data.results ?? []);
    } catch (err: any) {
      setSearchError(err?.message ?? "Search failed");
      setSearchHits([]);
    } finally {
      setSearchLoading(false);
    }
  }

  // ── Open a section (used from TOC, glossary hit, and search hit) ────────
  async function openSection(slug: string, sectionId: string) {
    try {
      const r = await fetch(`${API_BASE()}/rp/docs/${encodeURIComponent(slug)}/sections/${encodeURIComponent(sectionId)}`);
      if (!r.ok) return;
      const data = await r.json();
      setActiveSec(data.section);
      setDocSlug(slug);
    } catch { /* swallow — UI just stays put */ }
  }

  // ── Cite-into-corpus: jump from a decision-engine citation to the ingested text
  function citeInCorpus(query: string) {
    setSearchQ(query);
    setTab("search");
    runSearch(query);
  }

  const activeDoc = useMemo(() => docs.find((d) => d.slug === docSlug) ?? null, [docs, docSlug]);

  return (
    <>
      <SiteMeta
        title="Radiation Protection Knowledge Base — Kojie AI"
        description="Searchable glossary, definitions, acronyms, and section reader for LANL P121 and the broader RP regulatory corpus. Built for RCTs, health physicists, and decommissioning leads who need to look something up in the field."
        path="/rp"
        keywords="LANL P121, radiation protection, ALARA, DAC, RCT lookup, health physics glossary, 10 CFR 835, MARSSIM, DOE-STD-1098, dose limits, RWP"
      />
      <div className="min-h-screen bg-background text-foreground">
        {/* Page header */}
        <div className="border-b border-border">
          <div className="max-w-7xl mx-auto px-4 py-8">
            <div className="flex items-center gap-3 mb-2">
              <Library className="w-7 h-7 text-rose-400" />
              <h1 className="text-3xl font-bold tracking-tight">Radiation Protection Knowledge Base</h1>
            </div>
            <p className="text-muted-foreground max-w-3xl">
              Searchable glossary, definitions, acronyms, and full-section reader for the
              RP regulatory corpus. Type a term, run a phrase search, or browse a section
              tree end-to-end. Citations point back to the source paragraph so every answer
              is verifiable.
            </p>
          </div>
        </div>

        <div className="max-w-7xl mx-auto px-4 py-6 space-y-6">
          {/* Doc selector */}
          <div className="rounded-2xl border border-border bg-card p-4">
            <div className="flex flex-wrap items-center gap-3">
              <label className="text-xs font-mono uppercase tracking-wider text-muted-foreground">Source document</label>
              {loadingDocs ? (
                <span className="text-sm text-muted-foreground inline-flex items-center gap-2"><Loader2 className="w-3.5 h-3.5 animate-spin" /> loading corpus…</span>
              ) : docError ? (
                <span className="text-sm text-destructive">{docError}</span>
              ) : docs.length === 0 ? (
                <span className="text-sm text-muted-foreground">No documents ingested yet. Run <code className="font-mono text-xs">scripts/ingest-rp-doc.ts</code>.</span>
              ) : (
                <>
                  <select
                    value={docSlug}
                    onChange={(e) => { setDocSlug(e.target.value); setActiveSec(null); }}
                    className="bg-background border border-border rounded-md px-3 py-1.5 text-sm min-w-[280px]"
                  >
                    {docs.map((d) => (
                      <option key={d.slug} value={d.slug}>
                        {d.docNumber ? `${d.docNumber} — ` : ""}{d.title}{d.revision ? ` (Rev. ${d.revision})` : ""}
                      </option>
                    ))}
                  </select>
                  {activeDoc && (
                    <span className="text-xs text-muted-foreground inline-flex items-center gap-2">
                      {activeDoc.sourceOrg && <span className="px-1.5 py-0.5 rounded bg-rose-400/10 text-rose-300 font-mono">{activeDoc.sourceOrg}</span>}
                      {activeDoc.effectiveDate && <span>Effective {activeDoc.effectiveDate}</span>}
                      {activeDoc.pageCount && <span>· {activeDoc.pageCount} pages</span>}
                      {activeDoc.sourceUrl && (
                        <a href={activeDoc.sourceUrl} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 text-rose-300 hover:underline">
                          <ExternalLink className="w-3 h-3" /> source
                        </a>
                      )}
                    </span>
                  )}
                </>
              )}
            </div>
          </div>

          {/* Tab bar */}
          <div className="flex gap-1 border-b border-border">
            {([
              { k: "scenario", label: "Scenario Engine", icon: Workflow },
              { k: "glossary", label: "Glossary",     icon: BookOpen },
              { k: "search",   label: "Search",       icon: Search },
              { k: "browse",   label: "Browse TOC",   icon: Library },
            ] as { k: Tab; label: string; icon: typeof BookOpen }[]).map(({ k, label, icon: Icon }) => (
              <button
                key={k}
                onClick={() => setTab(k)}
                className={`px-4 py-2 -mb-px text-sm font-medium border-b-2 transition-colors inline-flex items-center gap-2 ${tab === k ? "border-rose-400 text-foreground" : "border-transparent text-muted-foreground hover:text-foreground"}`}
              >
                <Icon className="w-4 h-4" /> {label}
              </button>
            ))}
          </div>

          {/* Tab content + persistent section reader on the right */}
          {/* SCENARIO DECISION ENGINE (full width) */}
          {tab === "scenario" && (
            <div className="space-y-4">
              <div className="rounded-2xl border border-border bg-card p-4 text-sm text-muted-foreground">
                Enter a measured radiological scenario below. The engine returns the governing
                area posting, required controls and RWP triggers, applicable dose limits, and an
                ALARA tier — each citing the controlling 10 CFR 835 subsection. Click any citation
                to find the matching text in the ingested corpus.
              </div>
              <RpScenarioEngine onCite={citeInCorpus} />
            </div>
          )}

          {/* Tab content + persistent section reader on the right */}
          {tab !== "scenario" && (
          <div className="grid grid-cols-1 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.2fr)] gap-6">
            <div className="space-y-4">
              {/* GLOSSARY */}
              {tab === "glossary" && (
                <div className="rounded-2xl border border-border bg-card p-4">
                  <div className="flex flex-wrap items-center gap-2 mb-3">
                    <input
                      autoFocus
                      value={glossaryQ}
                      onChange={(e) => setGlossaryQ(e.target.value)}
                      placeholder="Search term or definition (e.g. ALARA, DAC, buffer area)…"
                      className="flex-1 min-w-[240px] bg-background border border-border rounded-md px-3 py-2 text-sm"
                    />
                    <select
                      value={glossaryKind}
                      onChange={(e) => setGlossaryKind(e.target.value as any)}
                      className="bg-background border border-border rounded-md px-3 py-2 text-sm"
                    >
                      <option value="">All entries</option>
                      <option value="definition">Definitions only</option>
                      <option value="acronym">Acronyms only</option>
                    </select>
                  </div>
                  {glossaryLoading && <div className="text-xs text-muted-foreground inline-flex items-center gap-2"><Loader2 className="w-3 h-3 animate-spin" /> searching…</div>}
                  {!glossaryLoading && glossaryHits.length === 0 && glossaryQ && (
                    <div className="text-sm text-muted-foreground py-6 text-center">No glossary entries matched <span className="font-mono">{glossaryQ}</span>.</div>
                  )}
                  <ul className="divide-y divide-border">
                    {glossaryHits.map((g) => (
                      <li key={g.id} className="py-3">
                        <div className="flex items-start justify-between gap-3">
                          <div>
                            <div className="font-semibold">
                              {g.term}
                              <span className="ml-2 text-[10px] font-mono uppercase text-rose-300/80 px-1.5 py-0.5 rounded bg-rose-400/10">{g.kind}</span>
                            </div>
                            <p className="text-sm text-muted-foreground mt-1 leading-relaxed">{g.definition}</p>
                          </div>
                          {g.sourceSection && (
                            <button
                              onClick={() => openSection(docs.find((d) => d.id === g.docId)?.slug ?? docSlug, g.sourceSection!)}
                              className="text-[11px] font-mono text-rose-300 hover:underline whitespace-nowrap"
                            >
                              §{g.sourceSection} →
                            </button>
                          )}
                        </div>
                      </li>
                    ))}
                  </ul>
                </div>
              )}

              {/* FULL-TEXT SEARCH */}
              {tab === "search" && (
                <div className="rounded-2xl border border-border bg-card p-4">
                  <form onSubmit={(e) => { e.preventDefault(); runSearch(); }} className="flex flex-wrap items-center gap-2 mb-3">
                    <input
                      autoFocus
                      value={searchQ}
                      onChange={(e) => setSearchQ(e.target.value)}
                      placeholder="Phrase search across all section bodies (e.g. radiological buffer area)…"
                      className="flex-1 min-w-[240px] bg-background border border-border rounded-md px-3 py-2 text-sm"
                    />
                    <button
                      type="submit"
                      disabled={searchLoading || !searchQ.trim()}
                      className="px-4 py-2 rounded-md bg-rose-500/90 hover:bg-rose-500 text-white text-sm font-medium disabled:opacity-50 inline-flex items-center gap-2"
                    >
                      {searchLoading ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Search className="w-3.5 h-3.5" />}
                      Search
                    </button>
                  </form>
                  {searchError && <div className="text-sm text-destructive mb-2">{searchError}</div>}
                  {!searchError && !searchLoading && searchHits.length === 0 && searchQ && (
                    <div className="text-sm text-muted-foreground py-6 text-center">No matches.</div>
                  )}
                  <ul className="divide-y divide-border">
                    {searchHits.map((h, i) => (
                      <li key={i} className="py-3">
                        <button
                          onClick={() => openSection(h.doc_slug, h.section_id)}
                          className="text-left w-full hover:bg-rose-400/5 -mx-2 px-2 py-1 rounded transition-colors"
                        >
                          <div className="flex items-center gap-2 text-[11px] font-mono text-muted-foreground mb-1">
                            <span className="text-rose-300">§{h.section_id}</span>
                            <span>·</span>
                            <span>{Array.isArray(h.heading_path) ? h.heading_path.slice(0, -1).join(" › ") : ""}</span>
                          </div>
                          <div className="font-medium">{h.title}</div>
                          {/* ts_headline uses non-HTML sentinels (⟦HL⟧…⟦/HL⟧) — */}
                          {/* renderSnippet React-escapes the surrounding text and emits <mark> nodes. */}
                          <p className="text-sm text-muted-foreground mt-1 leading-relaxed [&_mark]:bg-rose-400/20 [&_mark]:text-rose-100 [&_mark]:px-0.5 [&_mark]:rounded">
                            {renderSnippet(h.snippet)}
                          </p>
                        </button>
                      </li>
                    ))}
                  </ul>
                </div>
              )}

              {/* BROWSE TOC */}
              {tab === "browse" && (
                <div className="rounded-2xl border border-border bg-card p-4">
                  <div className="text-xs font-mono uppercase tracking-wider text-muted-foreground mb-3">
                    {sections.length} sections
                  </div>
                  <ul className="space-y-1 max-h-[70vh] overflow-y-auto pr-2">
                    {sections.map((s) => (
                      <li key={s.sectionId}>
                        <button
                          onClick={() => openSection(docSlug, s.sectionId)}
                          className={`w-full text-left px-2 py-1.5 rounded text-sm hover:bg-rose-400/5 transition-colors ${activeSection?.sectionId === s.sectionId ? "bg-rose-400/10 text-foreground" : "text-muted-foreground"}`}
                        >
                          <span className="font-mono text-xs text-rose-300/80 mr-2">§{s.sectionId}</span>
                          {s.title}
                        </button>
                      </li>
                    ))}
                  </ul>
                </div>
              )}
            </div>

            {/* Section reader (right pane) */}
            <div className="rounded-2xl border border-border bg-card p-5 min-h-[400px]">
              {!activeSection ? (
                <div className="text-sm text-muted-foreground text-center py-16">
                  Select a section from the glossary, search results, or TOC.
                </div>
              ) : (
                <article>
                  <div className="text-[11px] font-mono uppercase tracking-wider text-muted-foreground mb-2">
                    {Array.isArray(activeSection.headingPath) ? activeSection.headingPath.slice(0, -1).join(" › ") : ""}
                  </div>
                  <h2 className="text-xl font-bold mb-1">
                    <span className="font-mono text-rose-300 text-base mr-2">§{activeSection.sectionId}</span>
                    {activeSection.title}
                  </h2>
                  <pre className="whitespace-pre-wrap font-sans text-sm leading-relaxed text-foreground/90 mt-4">{activeSection.body}</pre>
                </article>
              )}
            </div>
          </div>
          )}
        </div>
      </div>
    </>
  );
}
