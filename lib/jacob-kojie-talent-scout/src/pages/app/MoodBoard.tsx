import { useEffect, useMemo, useState } from "react";
import { Link, useLocation } from "wouter";
import {
  ArrowLeft, RefreshCw, ExternalLink, Mail, Linkedin, Building2, Sparkles, Target,
  MapPin, Users, Printer, ChevronRight, X, ImageIcon, Info, ChevronDown, Network,
} from "lucide-react";
import { API_BASE, recruitingHeaders as apiHeaders } from "@/lib/recruitingApi";
import { bg, card, border, muted, text, teal, gold, btnPrimary, btnSecondary } from "@/lib/jobsShared";
import { AppLayout } from "@/components/layout/AppLayout";
import { CompanyWebsiteBrief, type WebsiteBrief } from "@/components/CompanyWebsiteBrief";
import { exportMoodBoardReport, homepageScreenshotUrl } from "@/lib/moodboard-export";

type DecisionMaker = {
  name: string | null;
  firstName: string | null;
  lastName: string | null;
  title: string | null;
  email: string | null;
  linkedinUrl: string | null;
  twitter: string | null;
  confidence: number | null;
  seniority: string | null;
  department: string | null;
};

type PointOfInterest = { label: string; value: string; source: string };

type MoodBoardNaicsCode = {
  code: string;
  sourceType: "company_website";
  sourceUrl: string;
  sourcePath: string;
  excerpt: string;
};

type CrawledPage = {
  url: string;
  path: string;
  title: string | null;
  headings: string[];
  paragraphs: string[];
};

type WebsiteIntel = {
  homepageUrl?: string;
  title: string | null;
  description: string | null;
  ogImage: string | null;
  headings: string[];
  pages?: CrawledPage[];
};

type Board = {
  id: number;
  companyName: string;
  domain: string | null;
  homepageUrl: string | null;
  status: "generating" | "ready" | "error";
  errorMessage: string | null;
  summary: string | null;
  bdmAngle: string | null;
  decisionMakers: DecisionMaker[] | null;
  pointsOfInterest: PointOfInterest[] | null;
  websiteIntel: WebsiteIntel | null;
  tags: string[] | null;
  naicsCodes: MoodBoardNaicsCode[] | null;
  websiteBrief?: WebsiteBrief | null;
  generatedAt: string;
  updatedAt: string;
};

// Bucket decision makers into leadership tiers based on title regex so we
// can render a stakeholder hierarchy without any new upstream data. This is
// a *visual* chain — we don't know real reporting lines, but tier + dept
// is a fair approximation that helps a BDM plan a top-down sequence.
type Tier = "C-Suite" | "VP" | "Director" | "Manager" | "Individual Contributor";
const TIER_ORDER: Tier[] = ["C-Suite", "VP", "Director", "Manager", "Individual Contributor"];

function inferTier(title: string | null | undefined): Tier {
  // Normalize: lowercase, collapse punctuation/dots/hyphens so "V.P.",
  // "Vice-President", "Head, Engineering", "Head - Ops" all match the same
  // patterns. We still bound matches with \b so we don't catch e.g.
  // "ceiling" or "presidential".
  const t = (title || "")
    .toLowerCase()
    .replace(/[.,]/g, " ")
    .replace(/[-_/]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
  if (!t) return "Individual Contributor";
  if (/\b(chief|c[ef]o|cto|cio|coo|cmo|cro|cso|founder|co\s?founder|owner|president|managing partner|general partner)\b/.test(t)) return "C-Suite";
  if (/\b(vp|v p|avp|svp|evp|vice president|head)\b/.test(t)) return "VP";
  // "Principal Engineer/Architect/Scientist/Consultant" etc. are senior IC
  // tracks, not managerial — only treat bare "principal" / "principal of"
  // as Director-level. Everything else with "principal X" stays an IC.
  if (/\bdirector\b/.test(t)) return "Director";
  if (/\bprincipal\b/.test(t) && !/\bprincipal\s+(engineer|architect|scientist|consultant|researcher|designer|analyst|developer|product manager)\b/.test(t)) return "Director";
  if (/\b(manager|mgr|supervisor|foreman|team lead|tech lead|engineering lead)\b/.test(t)) return "Manager";
  return "Individual Contributor";
}

function buildLeadershipChain(people: DecisionMaker[]): Array<{
  tier: Tier;
  groups: Array<{ department: string; people: DecisionMaker[] }>;
}> {
  const byTier = new Map<Tier, DecisionMaker[]>();
  for (const p of people) {
    const tier = inferTier(p.title);
    if (!byTier.has(tier)) byTier.set(tier, []);
    byTier.get(tier)!.push(p);
  }
  return TIER_ORDER
    .filter((tier) => byTier.has(tier))
    .map((tier) => {
      const list = byTier.get(tier)!;
      const byDept = new Map<string, DecisionMaker[]>();
      for (const p of list) {
        const dept = (p.department || "General").replace(/\b\w/g, (c) => c.toUpperCase());
        if (!byDept.has(dept)) byDept.set(dept, []);
        byDept.get(dept)!.push(p);
      }
      const groups = Array.from(byDept.entries())
        .map(([department, people]) => ({
          department,
          people: people.sort((a, b) => (b.confidence ?? 0) - (a.confidence ?? 0)),
        }))
        .sort((a, b) => b.people.length - a.people.length);
      return { tier, groups };
    });
}

// Split an LLM paragraph block into bullet lines, when the paragraph
// is clearly a bullet list. Otherwise return null so the caller can
// render it as plain prose.
function paragraphBullets(p: string): string[] | null {
  const lines = p.split("\n").map((l) => l.trim()).filter(Boolean);
  const bulletish = lines.filter((l) => /^[-*•]\s+/.test(l) || /^\d+[.)]\s+/.test(l));
  if (bulletish.length >= 2 && bulletish.length === lines.length) {
    return lines.map((l) => l.replace(/^[-*•]\s+/, "").replace(/^\d+[.)]\s+/, ""));
  }
  return null;
}

/**
 * Clickable prose. Splits an LLM string into paragraphs / bullets and exposes
 * each chunk to a click handler so the parent can open the evidence drawer
 * scoped to which section the user tapped. Visually identical to plain prose
 * until hover — keeps the page calm but discoverable.
 */
function ClickableProse({
  text: body, accent, onOpenEvidence,
}: {
  text: string | null;
  accent: string;
  onOpenEvidence: (excerpt: string) => void;
}) {
  if (!body) {
    return <div style={{ color: muted, fontSize: 12.5, fontStyle: "italic" }}>No content generated.</div>;
  }
  const paragraphs = body.split(/\n{2,}/).filter(Boolean);

  return (
    <div style={{ display: "grid", gap: 8 }}>
      {paragraphs.map((p: string, i: number) => {
        const bullets = paragraphBullets(p);
        if (bullets) {
          return (
            <ul key={i} style={{ margin: "4px 0", paddingLeft: 0, listStyle: "none", display: "grid", gap: 6 }}>
              {bullets.map((b, j) => (
                <ClickableLine key={j} text={b} accent={accent} onClick={() => onOpenEvidence(b)} bullet />
              ))}
            </ul>
          );
        }
        return (
          <ClickableLine key={i} text={p} accent={accent} onClick={() => onOpenEvidence(p)} />
        );
      })}
    </div>
  );
}

function ClickableLine({
  text: body, accent, onClick, bullet = false,
}: {
  text: string;
  accent: string;
  onClick: () => void;
  bullet?: boolean;
}) {
  const [hover, setHover] = useState(false);
  return (
    <li
      onMouseEnter={() => setHover(true)}
      onMouseLeave={() => setHover(false)}
      onClick={onClick}
      title="Click to see grounding evidence"
      style={{
        listStyle: "none",
        cursor: "pointer",
        padding: bullet ? "6px 8px 6px 10px" : "8px 10px",
        borderRadius: 6,
        borderLeft: `2px solid ${hover ? accent : "transparent"}`,
        background: hover ? `${accent}10` : "transparent",
        transition: "background 120ms ease, border-color 120ms ease",
        display: "grid",
        gridTemplateColumns: "1fr auto",
        gap: 6,
        alignItems: "start",
      }}
    >
      <div style={{ fontSize: 13.5, color: text, lineHeight: 1.6 }}>
        {bullet && <span style={{ color: accent, marginRight: 6, fontWeight: 700 }}>•</span>}
        {body}
      </div>
      <ChevronRight
        size={12}
        style={{
          color: hover ? accent : muted,
          opacity: hover ? 1 : 0.35,
          marginTop: 4,
          transition: "opacity 120ms ease, color 120ms ease",
        }}
      />
    </li>
  );
}

/**
 * Right-side evidence drawer — opens when the user clicks any clickable
 * chunk in the brief / angle / POI rows. Shows the *real* grounding signals
 * the synthesis ran against, so users can audit any claim back to its
 * homepage line, heading, Hunter person, or tag.
 */
function EvidenceDrawer({
  open, onClose, focus, board,
}: {
  open: boolean;
  onClose: () => void;
  focus: string | null;
  board: Board;
}) {
  if (!open) return null;
  const wi = board.websiteIntel;
  const dm = board.decisionMakers || [];
  const screenshot = homepageScreenshotUrl(board.homepageUrl, 800);

  return (
    <>
      <div
        onClick={onClose}
        style={{
          position: "fixed", inset: 0, background: "rgba(0,0,0,0.55)",
          zIndex: 90, backdropFilter: "blur(2px)",
        }}
      />
      <aside
        style={{
          position: "fixed", top: 0, right: 0, bottom: 0,
          width: "min(460px, 92vw)", background: bg, borderLeft: `1px solid ${border}`,
          padding: "18px 18px 24px", overflowY: "auto", zIndex: 91,
          boxShadow: "-12px 0 32px rgba(0,0,0,0.4)",
        }}
      >
        <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: 14 }}>
          <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
            <Info size={14} color={teal} />
            <h3 style={{ margin: 0, fontSize: 13, textTransform: "uppercase", letterSpacing: 0.3, color: muted }}>
              Grounding Evidence
            </h3>
          </div>
          <button onClick={onClose} style={{ background: "none", border: "none", cursor: "pointer", color: muted }}>
            <X size={16} />
          </button>
        </div>

        {focus && (
          <div style={{
            background: `${teal}10`, border: `1px solid ${teal}33`, borderRadius: 8,
            padding: 10, marginBottom: 14, fontSize: 12.5, color: text, lineHeight: 1.5,
          }}>
            <div style={{ fontSize: 9.5, color: teal, letterSpacing: 0.5, textTransform: "uppercase", marginBottom: 4 }}>
              You clicked
            </div>
            "{focus.length > 280 ? focus.slice(0, 280) + "…" : focus}"
          </div>
        )}

        {screenshot && (
          <div style={{ marginBottom: 14 }}>
            <div style={evidenceSectionLabel}>Homepage</div>
            <a href={board.homepageUrl || "#"} target="_blank" rel="noreferrer"
               style={{ display: "block", borderRadius: 8, overflow: "hidden", border: `1px solid ${border}` }}>
              <img src={screenshot} alt="Homepage" style={{ width: "100%", display: "block" }}
                   onError={(e) => { (e.currentTarget.parentElement as HTMLElement).style.display = "none"; }} />
            </a>
          </div>
        )}

        {wi?.title && (
          <EvidenceRow label="Tagline" value={wi.title} source="homepage <title>" />
        )}
        {wi?.description && (
          <EvidenceRow label="Positioning" value={wi.description} source="homepage meta description" />
        )}
        {wi?.headings && wi.headings.length > 0 && (
          <div style={{ marginBottom: 14 }}>
            <div style={evidenceSectionLabel}>Homepage Headings ({wi.headings.length})</div>
            <div style={{ display: "flex", flexWrap: "wrap", gap: 4 }}>
              {wi.headings.map((h, i) => (
                <span key={i} style={{
                  fontSize: 11, color: text, background: card, border: `1px solid ${border}`,
                  padding: "3px 7px", borderRadius: 4,
                }}>{h}</span>
              ))}
            </div>
          </div>
        )}

        {wi?.pages && wi.pages.length > 1 && (
          <div style={{ marginBottom: 14 }}>
            <div style={evidenceSectionLabel}>Pages Crawled ({wi.pages.length})</div>
            <div style={{ display: "grid", gap: 6 }}>
              {wi.pages.map((p, i) => (
                <a key={i} href={p.url} target="_blank" rel="noreferrer"
                  style={{
                    fontSize: 11.5, color: text, textDecoration: "none",
                    background: card, border: `1px solid ${border}`,
                    padding: "5px 8px", borderRadius: 4, display: "block",
                    lineHeight: 1.4,
                  }}
                  title={p.title || p.url}
                >
                  <code style={{ color: teal, fontSize: 10.5 }}>{p.path}</code>
                  {p.title && <span style={{ color: muted, marginLeft: 6 }}>· {p.title.slice(0, 80)}</span>}
                  {p.headings[0] && (
                    <div style={{ color: muted, fontSize: 10.5, marginTop: 2 }}>
                      {p.headings.slice(0, 2).join(" · ").slice(0, 140)}
                    </div>
                  )}
                </a>
              ))}
            </div>
          </div>
        )}

        {dm.length > 0 && (
          <div style={{ marginBottom: 14 }}>
            <div style={evidenceSectionLabel}>Decision Makers ({dm.length})</div>
            <div style={{ display: "grid", gap: 4 }}>
              {dm.slice(0, 10).map((p, i) => (
                <div key={i} style={{ fontSize: 11.5, color: text, lineHeight: 1.4 }}>
                  <b>{p.name || p.email || "Unknown"}</b>
                  {p.title && <span style={{ color: muted }}> — {p.title}</span>}
                </div>
              ))}
            </div>
          </div>
        )}

        {board.tags && board.tags.length > 0 && (
          <div style={{ marginBottom: 14 }}>
            <div style={evidenceSectionLabel}>Extracted Tags</div>
            <div style={{ display: "flex", flexWrap: "wrap", gap: 4 }}>
              {board.tags.map((t) => (
                <span key={t} style={{
                  fontSize: 10.5, color: teal, background: `${teal}10`, border: `1px solid ${teal}33`,
                  padding: "2px 8px", borderRadius: 4,
                }}>{t}</span>
              ))}
            </div>
          </div>
        )}

        <p style={{ fontSize: 10.5, color: muted, marginTop: 18, lineHeight: 1.5 }}>
          The executive brief and BDM angle are Gemini syntheses grounded in the signals shown
          above. Nothing else informed the output — if a fact isn't here, the model shouldn't
          have claimed it.
        </p>
      </aside>
    </>
  );
}

const evidenceSectionLabel: React.CSSProperties = {
  fontSize: 9.5, color: muted, letterSpacing: 0.5, textTransform: "uppercase", marginBottom: 6,
};

function EvidenceRow({ label, value, source }: { label: string; value: string; source: string }) {
  return (
    <div style={{ marginBottom: 12 }}>
      <div style={evidenceSectionLabel}>{label}</div>
      <div style={{ fontSize: 12.5, color: text, lineHeight: 1.5 }}>{value}</div>
      <div style={{ fontSize: 9.5, color: muted, marginTop: 3 }}>source: {source}</div>
    </div>
  );
}

export default function MoodBoard({ id }: { id: number }) {
  const [, setLocation] = useLocation();
  const [board, setBoard] = useState<Board | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [refreshing, setRefreshing] = useState(false);

  // Evidence drawer state — focus stores what the user clicked so the drawer
  // can highlight it at the top.
  const [evidenceOpen, setEvidenceOpen] = useState(false);
  const [evidenceFocus, setEvidenceFocus] = useState<string | null>(null);

  // Expandable POI rows so users can drill into a single signal without
  // leaving the page.
  const [expandedPoi, setExpandedPoi] = useState<number | null>(null);

  const load = async () => {
    try {
      const r = await fetch(`${API_BASE}/api/recruiting/mood-boards/${id}`, { headers: apiHeaders() });
      if (!r.ok) throw new Error(`HTTP ${r.status}`);
      const b: Board = await r.json();
      setBoard(b);
      setError(null);
      return b;
    } catch (e: any) {
      setError(e?.message || "Failed to load mood board");
      return null;
    } finally {
      setLoading(false);
    }
  };

  // Poll while generating so a freshly-bridged board lights up automatically.
  useEffect(() => {
    let cancelled = false;
    let timer: any;
    (async () => {
      const b = await load();
      if (cancelled) return;
      if (b && b.status === "generating") {
        timer = setInterval(async () => {
          const b2 = await load();
          if (b2 && b2.status !== "generating" && timer) { clearInterval(timer); timer = null; }
        }, 2500);
      }
    })();
    return () => { cancelled = true; if (timer) clearInterval(timer); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id]);

  const refresh = async () => {
    if (!board) return;
    setRefreshing(true);
    try {
      const r = await fetch(`${API_BASE}/api/recruiting/mood-boards/generate`, {
        method: "POST",
        headers: { "Content-Type": "application/json", ...apiHeaders() },
        body: JSON.stringify({
          companyName: board.companyName,
          domain: board.domain,
          refresh: true,
        }),
      });
      const j = await r.json();
      if (!r.ok) throw new Error(j?.error || `HTTP ${r.status}`);
      setBoard(j.board);
    } catch (e: any) {
      setError(e?.message || "Failed to refresh");
    } finally {
      setRefreshing(false);
    }
  };

  const openEvidence = (excerpt: string) => {
    setEvidenceFocus(excerpt);
    setEvidenceOpen(true);
  };

  const screenshotUrl = useMemo(
    () => homepageScreenshotUrl(board?.homepageUrl, 1200),
    [board?.homepageUrl],
  );

  if (loading) {
    return <AppLayout><div style={{ color: muted, fontSize: 13 }}>Loading mood board…</div></AppLayout>;
  }
  if (!board) {
    return (
      <AppLayout>
        <div style={{ color: text }}>
          <div style={{ color: "#fca5a5", marginBottom: 12 }}>{error || "Mood board not found"}</div>
          <Link href="/app/mood-boards" style={{ ...btnSecondary, textDecoration: "none" }}><ArrowLeft size={12} /> Back to mood boards</Link>
        </div>
      </AppLayout>
    );
  }

  const isGenerating = board.status === "generating";
  const isReady = board.status === "ready";
  const dm = board.decisionMakers || [];
  const poi = board.pointsOfInterest || [];

  return (
    <AppLayout>
    <div style={{ color: text }}>
      <div style={{ maxWidth: 1100, margin: "0 auto" }}>
        <div style={{ display: "flex", alignItems: "center", gap: 12, marginBottom: 18, flexWrap: "wrap" }}>
          <Link href="/app/mood-boards" style={{ ...btnSecondary, textDecoration: "none" }}>
            <ArrowLeft size={12} /> All boards
          </Link>
          <div style={{ width: 44, height: 44, borderRadius: 10, background: `${teal}18`, display: "flex", alignItems: "center", justifyContent: "center" }}>
            <Building2 size={22} color={teal} />
          </div>
          <div style={{ flex: 1, minWidth: 0 }}>
            <div style={{ display: "flex", alignItems: "center", gap: 10, flexWrap: "wrap" }}>
              <h1 style={{ fontSize: 22, fontWeight: 700, margin: 0 }}>{board.companyName}</h1>
              {isGenerating && <span style={{ fontSize: 10, color: gold, background: `${gold}18`, border: `1px solid ${gold}44`, padding: "2px 8px", borderRadius: 4 }}>GENERATING…</span>}
              {board.status === "error" && <span style={{ fontSize: 10, color: "#fca5a5", background: "#ef444418", border: "1px solid #ef444444", padding: "2px 8px", borderRadius: 4 }}>{board.errorMessage || "ERROR"}</span>}
            </div>
            <div style={{ fontSize: 12, color: muted, marginTop: 4, display: "flex", gap: 10, flexWrap: "wrap" }}>
              {board.domain && <span>{board.domain}</span>}
              {board.homepageUrl && (
                <a href={board.homepageUrl} target="_blank" rel="noreferrer" style={{ color: teal, textDecoration: "none", display: "inline-flex", gap: 4, alignItems: "center" }}>
                  <ExternalLink size={10} /> Open homepage
                </a>
              )}
              <span>· generated {new Date(board.generatedAt).toLocaleString()}</span>
            </div>
            {board.tags && board.tags.length > 0 && (
              <div style={{ marginTop: 8, display: "flex", flexWrap: "wrap", gap: 6 }}>
                {board.tags.map((t) => (
                  <span key={t} style={{ fontSize: 10.5, color: teal, background: `${teal}10`, border: `1px solid ${teal}33`, padding: "2px 8px", borderRadius: 4 }}>{t}</span>
                ))}
              </div>
            )}
          </div>
          <button
            onClick={() => exportMoodBoardReport(board)}
            disabled={!isReady}
            style={{
              ...btnSecondary,
              borderColor: `${teal}66`, color: teal, background: `${teal}12`,
              opacity: isReady ? 1 : 0.4, cursor: isReady ? "pointer" : "not-allowed",
            }}
            title={isReady ? "Open a print-ready intelligence brief with embedded homepage screenshot" : "Wait for generation to finish"}
          >
            <Printer size={12} /> Export report
          </button>
          <button onClick={refresh} disabled={refreshing || isGenerating} style={{ ...btnPrimary, opacity: refreshing || isGenerating ? 0.5 : 1 }}>
            <RefreshCw size={12} /> {refreshing ? "Refreshing…" : "Refresh"}
          </button>
        </div>

        {error && (
          <div style={{ marginBottom: 16, padding: 10, borderRadius: 8, background: "#ef444412", border: "1px solid #ef444444", color: "#fca5a5", fontSize: 12 }}>{error}</div>
        )}

        {/* Homepage screenshot card — full-width banner at the top. */}
        {screenshotUrl && (
          <section style={{
            background: card, border: `1px solid ${border}`, borderRadius: 12,
            overflow: "hidden", marginBottom: 16, position: "relative",
          }}>
            <div style={{
              display: "flex", alignItems: "center", justifyContent: "space-between",
              padding: "10px 14px", borderBottom: `1px solid ${border}`,
            }}>
              <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
                <ImageIcon size={13} color={teal} />
                <span style={{ fontSize: 11, color: muted, letterSpacing: 0.3, textTransform: "uppercase" }}>
                  Homepage
                </span>
              </div>
              {board.homepageUrl && (
                <a href={board.homepageUrl} target="_blank" rel="noreferrer"
                   style={{ color: teal, fontSize: 11, textDecoration: "none", display: "inline-flex", alignItems: "center", gap: 4 }}>
                  <ExternalLink size={11} /> {board.homepageUrl}
                </a>
              )}
            </div>
            <a href={board.homepageUrl || "#"} target="_blank" rel="noreferrer" style={{ display: "block" }}>
              <img
                src={screenshotUrl}
                alt={`${board.companyName} homepage`}
                style={{ width: "100%", display: "block", maxHeight: 420, objectFit: "cover", objectPosition: "top" }}
                onError={(e) => {
                  // If the screenshot service is down or the URL isn't reachable,
                  // collapse the whole card so the page doesn't show a broken image.
                  const sec = (e.currentTarget.closest("section") as HTMLElement | null);
                  if (sec) sec.style.display = "none";
                }}
              />
            </a>
          </section>
        )}

        <section style={{ background: card, border: `1px solid ${border}`, borderRadius: 12, padding: 16, marginBottom: 16 }}>
          <div style={{ display: "flex", alignItems: "center", gap: 8, marginBottom: 10 }}>
            <Building2 size={14} color={teal} />
            <h2 style={{ fontSize: 13, fontWeight: 700, margin: 0, letterSpacing: 0.3, textTransform: "uppercase", color: muted }}>NAICS Codes</h2>
          </div>
          {board.naicsCodes?.length ? (
            <div style={{ display: "grid", gap: 10 }}>
              {board.naicsCodes.map((item, index) => (
                <div key={`${item.code}-${item.sourceUrl}-${index}`} style={{ padding: "9px 11px", borderRadius: 8, background: bg, border: `1px solid ${border}` }}>
                  <div style={{ display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
                    <strong style={{ fontFamily: "monospace", color: teal }}>NAICS {item.code}</strong>
                    <span style={{ fontSize: 10.5, color: muted }}>Website-sourced from crawled company pages · {item.sourcePath} · not registry-confirmed</span>
                    {item.sourceUrl && <a href={item.sourceUrl} target="_blank" rel="noreferrer" style={{ color: teal, fontSize: 10.5, textDecoration: "none" }}>Open source</a>}
                  </div>
                  {item.excerpt && <div style={{ fontSize: 11.5, color: text, lineHeight: 1.5, marginTop: 5 }}>{item.excerpt}</div>}
                </div>
              ))}
            </div>
          ) : (
            <div style={{ fontSize: 12.5, color: muted }}>
              NAICS unknown — no exact 6-digit code was found in crawled company pages. Company-page extraction only; registry data is not checked. No code has been inferred.
            </div>
          )}
        </section>

        <div style={{ marginBottom: 16 }}>
          <CompanyWebsiteBrief brief={board.websiteBrief} />
        </div>

        <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 16 }}>
          {/* Executive Brief — clickable to drill into grounding */}
          <section style={{ background: card, border: `1px solid ${border}`, borderRadius: 12, padding: 16, gridColumn: "1 / -1" }}>
            <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: 8 }}>
              <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
                <Sparkles size={14} color={teal} />
                <h2 style={{ fontSize: 13, fontWeight: 700, margin: 0, letterSpacing: 0.3, textTransform: "uppercase", color: muted }}>Executive Brief</h2>
              </div>
              {board.summary && (
                <span style={{ fontSize: 10, color: muted, fontStyle: "italic" }}>click any line to see evidence →</span>
              )}
            </div>
            <ClickableProse text={board.summary} accent={teal} onOpenEvidence={openEvidence} />
          </section>

          {/* BDM angle — clickable bullets */}
          <section style={{ background: card, border: `1px solid ${border}`, borderRadius: 12, padding: 16, gridColumn: "1 / -1" }}>
            <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: 8 }}>
              <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
                <Target size={14} color={gold} />
                <h2 style={{ fontSize: 13, fontWeight: 700, margin: 0, letterSpacing: 0.3, textTransform: "uppercase", color: muted }}>BDM Angle · Full-Service Implementation</h2>
              </div>
              {board.bdmAngle && (
                <span style={{ fontSize: 10, color: muted, fontStyle: "italic" }}>click any line to see evidence →</span>
              )}
            </div>
            <ClickableProse text={board.bdmAngle} accent={gold} onOpenEvidence={openEvidence} />
          </section>

          {/* Leadership chain — derived from the same Hunter people list,
              bucketed into tiers (C-Suite → IC) and grouped by department.
              Gives a BDM a top-down account map at a glance without any
              new upstream call. */}
          {dm.length > 0 && (() => {
            const chain = buildLeadershipChain(dm);
            if (chain.length === 0) return null;
            return (
              <section style={{ background: card, border: `1px solid ${border}`, borderRadius: 12, padding: 16, gridColumn: "1 / -1" }}>
                <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: 12 }}>
                  <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
                    <Network size={14} color={gold} />
                    <h2 style={{ fontSize: 13, fontWeight: 700, margin: 0, letterSpacing: 0.3, textTransform: "uppercase", color: muted }}>Leadership Chain</h2>
                  </div>
                  <span style={{ fontSize: 10, color: muted, fontStyle: "italic" }}>tiers inferred from titles · grouped by department</span>
                </div>
                <div style={{ display: "grid", gap: 10 }}>
                  {chain.map(({ tier, groups }) => {
                    const tierAccent = tier === "C-Suite" ? gold : tier === "VP" ? teal : muted;
                    const totalPeople = groups.reduce((n, g) => n + g.people.length, 0);
                    return (
                      <div key={tier} style={{
                        background: bg,
                        border: `1px solid ${border}`,
                        borderLeft: `3px solid ${tierAccent}`,
                        borderRadius: 8,
                        padding: "10px 12px",
                      }}>
                        <div style={{ display: "flex", alignItems: "baseline", justifyContent: "space-between", marginBottom: 8 }}>
                          <span style={{
                            fontSize: 11, fontWeight: 700, color: tierAccent,
                            letterSpacing: 0.5, textTransform: "uppercase",
                          }}>{tier}</span>
                          <span style={{ fontSize: 10.5, color: muted }}>{totalPeople} {totalPeople === 1 ? "person" : "people"}</span>
                        </div>
                        <div style={{ display: "grid", gap: 8 }}>
                          {groups.map((g) => (
                            <div key={g.department}>
                              <div style={{
                                fontSize: 10, color: muted, textTransform: "uppercase",
                                letterSpacing: 0.4, marginBottom: 4,
                              }}>{g.department}</div>
                              <div style={{ display: "flex", flexWrap: "wrap", gap: 6 }}>
                                {g.people.map((p, i) => (
                                  <span key={i} style={{
                                    display: "inline-flex", alignItems: "center", gap: 6,
                                    fontSize: 11.5, color: text,
                                    background: card,
                                    border: `1px solid ${border}`,
                                    padding: "4px 8px", borderRadius: 6,
                                  }}>
                                    <span style={{ fontWeight: 600 }}>{p.name || p.email || "—"}</span>
                                    {p.title && <span style={{ color: muted, fontSize: 10.5 }}>· {p.title}</span>}
                                    {p.email && (
                                      <a href={`mailto:${p.email}`} title={p.email}
                                         style={{ color: teal, display: "inline-flex", alignItems: "center", textDecoration: "none" }}>
                                        <Mail size={10} />
                                      </a>
                                    )}
                                    {p.linkedinUrl && (
                                      <a href={p.linkedinUrl} target="_blank" rel="noreferrer"
                                         style={{ color: "#7cc4ff", display: "inline-flex", alignItems: "center", textDecoration: "none" }}>
                                        <Linkedin size={10} />
                                      </a>
                                    )}
                                  </span>
                                ))}
                              </div>
                            </div>
                          ))}
                        </div>
                      </div>
                    );
                  })}
                </div>
              </section>
            );
          })()}

          {/* Decision makers */}
          <section style={{ background: card, border: `1px solid ${border}`, borderRadius: 12, padding: 16 }}>
            <div style={{ display: "flex", alignItems: "center", gap: 8, marginBottom: 10 }}>
              <Users size={14} color={teal} />
              <h2 style={{ fontSize: 13, fontWeight: 700, margin: 0, letterSpacing: 0.3, textTransform: "uppercase", color: muted }}>Decision Makers</h2>
              {dm.length > 0 && <span style={{ fontSize: 10.5, color: muted }}>· {dm.length} surfaced via Hunter</span>}
            </div>
            {dm.length === 0 ? (
              <div style={{ color: muted, fontSize: 12.5, fontStyle: "italic" }}>
                No decision makers surfaced. {board.domain ? "Hunter returned no results for this domain." : "Add a domain and refresh to enumerate people."}
              </div>
            ) : (
              <div style={{ display: "grid", gap: 8 }}>
                {dm.slice(0, 12).map((p, i) => (
                  <div key={i} style={{ background: bg, border: `1px solid ${border}`, borderRadius: 8, padding: "8px 10px" }}>
                    <div style={{ fontWeight: 600, fontSize: 13 }}>{p.name || p.email || "Unknown"}</div>
                    {p.title && <div style={{ fontSize: 11.5, color: muted, marginTop: 1 }}>{p.title}{p.department ? ` · ${p.department}` : ""}</div>}
                    <div style={{ marginTop: 5, display: "flex", flexWrap: "wrap", gap: 8, alignItems: "center", fontSize: 11.5 }}>
                      {p.email && (
                        <a href={`mailto:${p.email}`} style={{ color: teal, textDecoration: "none", display: "inline-flex", alignItems: "center", gap: 4 }}>
                          <Mail size={11} /> {p.email}
                        </a>
                      )}
                      {p.linkedinUrl && (
                        <a href={p.linkedinUrl} target="_blank" rel="noreferrer" style={{ color: "#7cc4ff", textDecoration: "none", display: "inline-flex", alignItems: "center", gap: 4 }}>
                          <Linkedin size={11} /> LinkedIn
                        </a>
                      )}
                      {p.confidence != null && <span style={{ color: muted, fontSize: 10 }}>· {p.confidence}% confidence</span>}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </section>

          {/* Points of interest — each row is clickable. URL rows open the link;
              text rows expand inline to show the source + a button to view
              full grounding evidence in the side drawer. */}
          <section style={{ background: card, border: `1px solid ${border}`, borderRadius: 12, padding: 16 }}>
            <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: 10 }}>
              <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
                <MapPin size={14} color={gold} />
                <h2 style={{ fontSize: 13, fontWeight: 700, margin: 0, letterSpacing: 0.3, textTransform: "uppercase", color: muted }}>Points of Interest</h2>
              </div>
              {poi.length > 0 && (
                <span style={{ fontSize: 10, color: muted, fontStyle: "italic" }}>click to expand →</span>
              )}
            </div>
            {poi.length === 0 ? (
              <div style={{ color: muted, fontSize: 12.5, fontStyle: "italic" }}>No homepage signal captured.</div>
            ) : (
              <div style={{ display: "grid", gap: 4 }}>
                {poi.map((p, i) => {
                  const isUrl = /^https?:\/\//.test(p.value);
                  const expanded = expandedPoi === i;
                  return (
                    <div
                      key={i}
                      onClick={() => {
                        if (isUrl) {
                          window.open(p.value, "_blank", "noreferrer");
                        } else {
                          setExpandedPoi(expanded ? null : i);
                        }
                      }}
                      style={{
                        padding: "8px 8px",
                        borderRadius: 6,
                        cursor: "pointer",
                        background: expanded ? `${gold}10` : "transparent",
                        borderLeft: `2px solid ${expanded ? gold : "transparent"}`,
                        transition: "background 120ms ease, border-color 120ms ease",
                      }}
                      onMouseEnter={(e) => { if (!expanded) (e.currentTarget.style.background = `${gold}08`); }}
                      onMouseLeave={(e) => { if (!expanded) (e.currentTarget.style.background = "transparent"); }}
                    >
                      <div style={{ display: "grid", gridTemplateColumns: "auto 1fr auto", gap: 10, alignItems: "start" }}>
                        <div style={{ fontSize: 10.5, color: muted, textTransform: "uppercase", letterSpacing: 0.4, paddingTop: 2, minWidth: 90 }}>
                          {p.label}
                        </div>
                        <div style={{ fontSize: 12.5, color: text, wordBreak: "break-word" }}>
                          {isUrl ? (
                            <span style={{ color: teal, display: "inline-flex", alignItems: "center", gap: 4 }}>
                              <ExternalLink size={10} /> {p.value}
                            </span>
                          ) : p.value}
                          <div style={{ fontSize: 9.5, color: muted, marginTop: 1 }}>source: {p.source}</div>
                          {expanded && !isUrl && (
                            <button
                              type="button"
                              onClick={(e) => { e.stopPropagation(); openEvidence(p.value); }}
                              style={{
                                marginTop: 8, padding: "4px 8px", borderRadius: 4,
                                background: `${teal}18`, border: `1px solid ${teal}44`,
                                color: teal, fontSize: 10.5, cursor: "pointer", fontWeight: 600,
                                display: "inline-flex", alignItems: "center", gap: 4,
                              }}
                            >
                              <Info size={10} /> View full grounding evidence
                            </button>
                          )}
                        </div>
                        {!isUrl && (
                          <ChevronDown size={12} style={{
                            color: muted, marginTop: 4,
                            transform: expanded ? "rotate(180deg)" : "rotate(0deg)",
                            transition: "transform 150ms ease",
                          }} />
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </section>

          {/* Website mood */}
          {board.websiteIntel && (
            <section style={{ background: card, border: `1px solid ${border}`, borderRadius: 12, padding: 16, gridColumn: "1 / -1" }}>
              <div style={{ display: "flex", alignItems: "center", gap: 8, marginBottom: 10 }}>
                <Globe2Icon />
                <h2 style={{ fontSize: 13, fontWeight: 700, margin: 0, letterSpacing: 0.3, textTransform: "uppercase", color: muted }}>Website Mood</h2>
              </div>
              {board.websiteIntel.title && (
                <div style={{ fontSize: 14, color: text, fontWeight: 600 }}>{board.websiteIntel.title}</div>
              )}
              {board.websiteIntel.description && (
                <div style={{ fontSize: 12.5, color: muted, marginTop: 4 }}>{board.websiteIntel.description}</div>
              )}
              {board.websiteIntel.headings && board.websiteIntel.headings.length > 0 && (
                <div style={{ marginTop: 12, display: "flex", flexWrap: "wrap", gap: 6 }}>
                  {board.websiteIntel.headings.map((h, i) => (
                    <span key={i} style={{ fontSize: 11.5, color: text, background: bg, border: `1px solid ${border}`, padding: "4px 10px", borderRadius: 6 }}>{h}</span>
                  ))}
                </div>
              )}
            </section>
          )}
        </div>
      </div>

      <EvidenceDrawer
        open={evidenceOpen}
        onClose={() => setEvidenceOpen(false)}
        focus={evidenceFocus}
        board={board}
      />
    </div>
    </AppLayout>
  );
}

// Tiny inline icon — Globe2 wasn't already imported above and we want the
// import surface kept stable.
function Globe2Icon() {
  return (
    <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="#00e5ff" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <circle cx="12" cy="12" r="10" />
      <path d="M2 12h20" />
      <path d="M12 2a15.3 15.3 0 0 1 4 10 15.3 15.3 0 0 1-4 10 15.3 15.3 0 0 1-4-10 15.3 15.3 0 0 1 4-10z" />
    </svg>
  );
}
