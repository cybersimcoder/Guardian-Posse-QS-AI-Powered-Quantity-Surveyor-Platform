import { useEffect, useState } from "react";
import { Link, useLocation } from "wouter";
import { ArrowLeft, RefreshCw, ExternalLink, Mail, Linkedin, Building2, Sparkles, Target, MapPin, Users } from "lucide-react";
import { API_BASE, recruitingHeaders as apiHeaders } from "@/lib/recruitingApi";
import { bg, card, border, muted, text, teal, gold, btnPrimary, btnSecondary } from "@/lib/jobsShared";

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

type WebsiteIntel = {
  homepageUrl?: string;
  title: string | null;
  description: string | null;
  ogImage: string | null;
  headings: string[];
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
  generatedAt: string;
  updatedAt: string;
};

// Render a paragraph of LLM output — light markdown (bullets, bold) without
// pulling in a markdown lib. Keeps output safe and stylistically consistent.
function Prose({ children }: { children: string | null }) {
  if (!children) return <div style={{ color: muted, fontSize: 12.5, fontStyle: "italic" }}>No content generated.</div>;
  // Split paragraphs, render bullets if a paragraph is mostly bullet lines.
  const paragraphs = children.split(/\n{2,}/).filter(Boolean);
  return (
    <>
      {paragraphs.map((p, i) => {
        const lines = p.split("\n").map((l) => l.trim()).filter(Boolean);
        const bulletish = lines.filter((l) => /^[-*•]\s+/.test(l) || /^\d+[.)]\s+/.test(l));
        if (bulletish.length >= 2 && bulletish.length === lines.length) {
          return (
            <ul key={i} style={{ margin: "8px 0", paddingLeft: 20, color: text, fontSize: 13.5, lineHeight: 1.6 }}>
              {lines.map((l, j) => (
                <li key={j}>{l.replace(/^[-*•]\s+/, "").replace(/^\d+[.)]\s+/, "")}</li>
              ))}
            </ul>
          );
        }
        return <p key={i} style={{ margin: "8px 0", color: text, fontSize: 13.5, lineHeight: 1.65 }}>{p}</p>;
      })}
    </>
  );
}

export default function MoodBoard({ id }: { id: number }) {
  const [, setLocation] = useLocation();
  const [board, setBoard] = useState<Board | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [refreshing, setRefreshing] = useState(false);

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

  if (loading) {
    return <div style={{ minHeight: "100vh", background: bg, color: muted, padding: 40, fontSize: 13 }}>Loading mood board…</div>;
  }
  if (!board) {
    return (
      <div style={{ minHeight: "100vh", background: bg, color: text, padding: 40 }}>
        <div style={{ color: "#fca5a5", marginBottom: 12 }}>{error || "Mood board not found"}</div>
        <Link href="/app/mood-boards" style={{ ...btnSecondary, textDecoration: "none" }}><ArrowLeft size={12} /> Back to mood boards</Link>
      </div>
    );
  }

  const isGenerating = board.status === "generating";
  const dm = board.decisionMakers || [];
  const poi = board.pointsOfInterest || [];

  return (
    <div style={{ minHeight: "100vh", background: bg, color: text, padding: "24px 20px" }}>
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
          <button onClick={refresh} disabled={refreshing || isGenerating} style={{ ...btnPrimary, opacity: refreshing || isGenerating ? 0.5 : 1 }}>
            <RefreshCw size={12} /> {refreshing ? "Refreshing…" : "Refresh"}
          </button>
        </div>

        {error && (
          <div style={{ marginBottom: 16, padding: 10, borderRadius: 8, background: "#ef444412", border: "1px solid #ef444444", color: "#fca5a5", fontSize: 12 }}>{error}</div>
        )}

        <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 16 }}>
          {/* Summary */}
          <section style={{ background: card, border: `1px solid ${border}`, borderRadius: 12, padding: 16, gridColumn: "1 / -1" }}>
            <div style={{ display: "flex", alignItems: "center", gap: 8, marginBottom: 6 }}>
              <Sparkles size={14} color={teal} />
              <h2 style={{ fontSize: 13, fontWeight: 700, margin: 0, letterSpacing: 0.3, textTransform: "uppercase", color: muted }}>Executive Brief</h2>
            </div>
            <Prose>{board.summary}</Prose>
          </section>

          {/* BDM angle */}
          <section style={{ background: card, border: `1px solid ${border}`, borderRadius: 12, padding: 16, gridColumn: "1 / -1" }}>
            <div style={{ display: "flex", alignItems: "center", gap: 8, marginBottom: 6 }}>
              <Target size={14} color={gold} />
              <h2 style={{ fontSize: 13, fontWeight: 700, margin: 0, letterSpacing: 0.3, textTransform: "uppercase", color: muted }}>BDM Angle · Full-Service Implementation</h2>
            </div>
            <Prose>{board.bdmAngle}</Prose>
          </section>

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

          {/* Points of interest */}
          <section style={{ background: card, border: `1px solid ${border}`, borderRadius: 12, padding: 16 }}>
            <div style={{ display: "flex", alignItems: "center", gap: 8, marginBottom: 10 }}>
              <MapPin size={14} color={gold} />
              <h2 style={{ fontSize: 13, fontWeight: 700, margin: 0, letterSpacing: 0.3, textTransform: "uppercase", color: muted }}>Points of Interest</h2>
            </div>
            {poi.length === 0 ? (
              <div style={{ color: muted, fontSize: 12.5, fontStyle: "italic" }}>No homepage signal captured.</div>
            ) : (
              <div style={{ display: "grid", gap: 6 }}>
                {poi.map((p, i) => (
                  <div key={i} style={{ display: "grid", gridTemplateColumns: "auto 1fr", gap: 10, padding: "6px 0", borderBottom: i < poi.length - 1 ? `1px solid ${border}` : "none" }}>
                    <div style={{ fontSize: 10.5, color: muted, textTransform: "uppercase", letterSpacing: 0.4, paddingTop: 2 }}>{p.label}</div>
                    <div style={{ fontSize: 12.5, color: text, wordBreak: "break-word" }}>
                      {/^https?:\/\//.test(p.value) ? (
                        <a href={p.value} target="_blank" rel="noreferrer" style={{ color: teal, textDecoration: "none", display: "inline-flex", alignItems: "center", gap: 4 }}>
                          <ExternalLink size={10} /> {p.value}
                        </a>
                      ) : p.value}
                      <div style={{ fontSize: 9.5, color: muted, marginTop: 1 }}>source: {p.source}</div>
                    </div>
                  </div>
                ))}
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
    </div>
  );
}

// Tiny inline icon (avoid re-importing the lucide one to keep bundle stable
// alongside the other imports — Globe2 wasn't already imported above).
function Globe2Icon() {
  return (
    <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="#2da58a" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <circle cx="12" cy="12" r="10" />
      <path d="M2 12h20" />
      <path d="M12 2a15.3 15.3 0 0 1 4 10 15.3 15.3 0 0 1-4 10 15.3 15.3 0 0 1-4-10 15.3 15.3 0 0 1 4-10z" />
    </svg>
  );
}
