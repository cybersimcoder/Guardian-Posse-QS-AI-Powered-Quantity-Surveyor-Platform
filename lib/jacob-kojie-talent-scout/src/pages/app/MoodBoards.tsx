import { useEffect, useMemo, useState } from "react";
import { Link, useLocation } from "wouter";
import { Sparkles, Trash2, ExternalLink, Building2, Plus } from "lucide-react";
import { API_BASE, recruitingHeaders as apiHeaders } from "@/lib/recruitingApi";
import { AppLayout } from "@/components/layout/AppLayout";
import {
  card, border, muted, text, teal, gold,
  btnPrimary, btnSecondary, inpStyle,
  MOODBOARD_PREFILL_KEY, type MoodBoardPrefill,
} from "@/lib/jobsShared";

type BoardRow = {
  id: number;
  companyName: string;
  domain: string | null;
  homepageUrl: string | null;
  status: "generating" | "ready" | "error";
  errorMessage: string | null;
  tags: string[] | null;
  naicsCodes: Array<{ code: string; sourceType: "company_website"; sourceUrl: string; sourcePath: string }> | null;
  generatedAt: string;
  updatedAt: string;
};

export default function MoodBoards() {
  const [, setLocation] = useLocation();
  const [rows, setRows] = useState<BoardRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [companyName, setCompanyName] = useState("");
  const [domain, setDomain] = useState("");
  const [generating, setGenerating] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [bridgeBanner, setBridgeBanner] = useState<MoodBoardPrefill | null>(null);

  const load = async () => {
    setLoading(true);
    try {
      const r = await fetch(`${API_BASE}/api/recruiting/mood-boards`, { headers: apiHeaders() });
      if (!r.ok) throw new Error(`HTTP ${r.status}`);
      setRows(await r.json());
    } catch (e: any) {
      setError(e?.message || "Failed to load mood boards");
    } finally {
      setLoading(false);
    }
  };

  const generate = async (payload: { companyName: string; domain?: string; contactId?: number }) => {
    setGenerating(true);
    setError(null);
    try {
      const r = await fetch(`${API_BASE}/api/recruiting/mood-boards/generate`, {
        method: "POST",
        headers: { "Content-Type": "application/json", ...apiHeaders() },
        body: JSON.stringify(payload),
      });
      const j = await r.json();
      if (!r.ok) throw new Error(j?.error || `HTTP ${r.status}`);
      setCompanyName("");
      setDomain("");
      // Jump straight to the detail view — that's the payoff moment.
      setLocation(`/app/mood-boards/${j.board.id}`);
    } catch (e: any) {
      setError(e?.message || "Failed to generate mood board");
    } finally {
      setGenerating(false);
    }
  };

  // Consume bridge payload from Lead Finder. If a board already exists we
  // navigate to it (no duplicate work); otherwise we auto-fire generate.
  useEffect(() => {
    let cancelled = false;
    (async () => {
      let prefill: MoodBoardPrefill | null = null;
      try {
        const raw = sessionStorage.getItem(MOODBOARD_PREFILL_KEY);
        if (raw) {
          sessionStorage.removeItem(MOODBOARD_PREFILL_KEY);
          const p: MoodBoardPrefill = JSON.parse(raw);
          if (p && p.ts && p.companyName) prefill = p;
        }
      } catch {}

      await load();
      if (cancelled || !prefill) return;
      setBridgeBanner(prefill);
      // Auto-generate (or surface cached) — single click experience from Finder.
      await generate({
        companyName: prefill.companyName,
        domain: prefill.domain,
        contactId: prefill.contactId,
      });
    })();
    return () => { cancelled = true; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const deleteBoard = async (id: number) => {
    if (!confirm("Delete this mood board? This can't be undone.")) return;
    await fetch(`${API_BASE}/api/recruiting/mood-boards/${id}`, {
      method: "DELETE", headers: apiHeaders(),
    });
    setRows((r) => r.filter((b) => b.id !== id));
  };

  const sorted = useMemo(
    () => [...rows].sort((a, b) => +new Date(b.updatedAt) - +new Date(a.updatedAt)),
    [rows],
  );

  return (
    <AppLayout>
    <div style={{ color: text }}>
      <div style={{ maxWidth: 1100, margin: "0 auto" }}>
        <div style={{ display: "flex", alignItems: "center", gap: 10, marginBottom: 6 }}>
          <Sparkles size={20} color={teal} />
          <h1 style={{ fontSize: 22, fontWeight: 700, margin: 0 }}>Mood Boards</h1>
        </div>
        <p style={{ color: muted, fontSize: 13, marginTop: 0, marginBottom: 20, maxWidth: 720 }}>
          Persistent BDM-grade briefs on a target account. Every board fans out a Gemini synthesis,
          a Hunter domain search for decision makers, and a live homepage scrape — so you walk into the
          meeting already spun up. Boards are private to your session.
        </p>

        {bridgeBanner && (
          <div style={{ marginBottom: 16, padding: "10px 14px", borderRadius: 10, background: `${teal}12`, border: `1px solid ${teal}33`, color: text, fontSize: 12.5, display: "flex", alignItems: "center", gap: 8 }}>
            <Sparkles size={14} color={teal} />
            Loaded from <strong style={{ marginLeft: 4 }}>{bridgeBanner.source === "finder" ? "Lead Finder" : "Job Board"}</strong>
            <span style={{ color: muted }}>· {bridgeBanner.companyName}{bridgeBanner.domain ? ` (${bridgeBanner.domain})` : ""}</span>
          </div>
        )}

        {/* Manual generate form */}
        <div style={{ background: card, border: `1px solid ${border}`, borderRadius: 12, padding: 14, marginBottom: 20 }}>
          <div style={{ display: "flex", alignItems: "center", gap: 8, marginBottom: 10 }}>
            <Plus size={14} color={teal} />
            <span style={{ fontSize: 12.5, fontWeight: 600 }}>Create a new mood board</span>
          </div>
          <div style={{ display: "grid", gridTemplateColumns: "2fr 1.5fr auto", gap: 8 }}>
            <input
              style={inpStyle}
              placeholder="Company name (e.g. Smart Grid Integrations)"
              value={companyName}
              onChange={(e) => setCompanyName(e.target.value)}
              disabled={generating}
            />
            <input
              style={inpStyle}
              placeholder="Domain (optional, e.g. smartgridintegrations.com)"
              value={domain}
              onChange={(e) => setDomain(e.target.value)}
              disabled={generating}
            />
            <button
              style={{ ...btnPrimary, opacity: generating || !companyName.trim() ? 0.5 : 1 }}
              disabled={generating || !companyName.trim()}
              onClick={() => generate({
                companyName: companyName.trim(),
                domain: domain.trim() || undefined,
              })}
            >
              {generating ? "Generating…" : "Generate"}
            </button>
          </div>
          <div style={{ fontSize: 11, color: muted, marginTop: 8 }}>
            Re-generating the same company refreshes the existing board — no duplicates.
          </div>
        </div>

        {error && (
          <div style={{ marginBottom: 16, padding: 10, borderRadius: 8, background: "#ef444412", border: "1px solid #ef444444", color: "#fca5a5", fontSize: 12 }}>
            {error}
          </div>
        )}

        {loading ? (
          <div style={{ color: muted, fontSize: 13 }}>Loading…</div>
        ) : sorted.length === 0 ? (
          <div style={{ background: card, border: `1px dashed ${border}`, borderRadius: 12, padding: 28, textAlign: "center", color: muted, fontSize: 13 }}>
            No mood boards yet. Generate one above, or click <strong style={{ color: text }}>Create mood board</strong> from any row in <Link href="/app/finder" style={{ color: teal }}>Lead Finder</Link>.
          </div>
        ) : (
          <div style={{ display: "grid", gap: 10 }}>
            {sorted.map((b) => (
              <div key={b.id} style={{ background: card, border: `1px solid ${border}`, borderRadius: 12, padding: "12px 14px", display: "flex", alignItems: "center", gap: 12 }}>
                <div style={{ width: 36, height: 36, borderRadius: 8, background: `${teal}18`, display: "flex", alignItems: "center", justifyContent: "center", flex: "0 0 auto" }}>
                  <Building2 size={16} color={teal} />
                </div>
                <Link href={`/app/mood-boards/${b.id}`} style={{ flex: 1, minWidth: 0, textDecoration: "none", color: text }}>
                  <div style={{ fontWeight: 600, fontSize: 14, display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
                    {b.companyName}
                    {b.status === "generating" && <span style={{ fontSize: 10, color: gold, background: `${gold}18`, border: `1px solid ${gold}44`, padding: "1px 6px", borderRadius: 4 }}>GENERATING</span>}
                    {b.status === "error" && <span style={{ fontSize: 10, color: "#fca5a5", background: "#ef444418", border: "1px solid #ef444444", padding: "1px 6px", borderRadius: 4 }}>{b.errorMessage || "ERROR"}</span>}
                  </div>
                  <div style={{ fontSize: 11.5, color: muted, marginTop: 3, display: "flex", flexWrap: "wrap", gap: 8, alignItems: "center" }}>
                    {b.domain && <span>{b.domain}</span>}
                    <span>· updated {new Date(b.updatedAt).toLocaleString()}</span>
                    {b.naicsCodes?.length ? b.naicsCodes.map((item) => (
                      <span key={`${item.code}-${item.sourceUrl}`} title={`Website-sourced from company pages · ${item.sourcePath} · not registry-confirmed`} style={{ color: teal, background: `${teal}10`, border: `1px solid ${teal}33`, padding: "1px 6px", borderRadius: 4, fontSize: 10 }}>
                        NAICS {item.code} · website-sourced · not registry-confirmed
                      </span>
                    )) : <span title="No exact six-digit NAICS code found in crawled company pages. Registry data is not checked.">NAICS unknown</span>}
                    {b.tags?.slice(0, 4).map((t) => (
                      <span key={t} style={{ color: teal, background: `${teal}10`, border: `1px solid ${teal}33`, padding: "1px 6px", borderRadius: 4, fontSize: 10 }}>{t}</span>
                    ))}
                  </div>
                </Link>
                {b.homepageUrl && (
                  <a href={b.homepageUrl} target="_blank" rel="noreferrer" style={{ ...btnSecondary, padding: "6px 10px", fontSize: 11 }} title="Open homepage">
                    <ExternalLink size={11} /> Site
                  </a>
                )}
                <button onClick={() => deleteBoard(b.id)} style={{ ...btnSecondary, padding: "6px 10px", fontSize: 11, color: "#fca5a5", borderColor: "#ef444444" }} title="Delete">
                  <Trash2 size={11} />
                </button>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
    </AppLayout>
  );
}
