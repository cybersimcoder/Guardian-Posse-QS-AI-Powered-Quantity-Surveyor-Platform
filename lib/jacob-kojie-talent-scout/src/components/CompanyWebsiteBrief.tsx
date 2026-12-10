import { FileText, ExternalLink } from "lucide-react";
import { bg, card, border, muted, text, teal, gold } from "@/lib/jobsShared";

export type WebsiteBriefKey = "who" | "what" | "when" | "where" | "why" | "how";
export type WebsiteBriefFinding = {
  excerpt: string;
  sourceUrl: string;
  sourcePath: string;
  retrievedAt: string;
  publishedAt: string | null;
};
export type WebsiteBrief = {
  version: 1;
  retrievedAt: string;
  homepageUrl: string | null;
  pagesReviewed: number;
  sections: Array<{
    key: WebsiteBriefKey;
    title: string;
    status: "website_stated" | "not_stated";
    findings: WebsiteBriefFinding[];
  }>;
};

export const NOT_STATED = "Not stated on the reviewed pages.";
const ORDER: WebsiteBriefKey[] = ["who", "what", "when", "where", "why", "how"];
const TITLES: Record<WebsiteBriefKey, string> = {
  who: "Who", what: "What", when: "When", where: "Where", why: "Why", how: "How",
};

function fmt(iso: string): string {
  const d = new Date(iso);
  return Number.isNaN(d.getTime()) ? iso : d.toLocaleDateString(undefined, { year: "numeric", month: "short", day: "numeric" });
}

export function CompanyWebsiteBrief({ brief }: { brief: WebsiteBrief | null | undefined }) {
  return (
    <section data-testid="company-website-brief" style={{ background: card, border: `1px solid ${border}`, borderRadius: 12, padding: 16, gridColumn: "1 / -1" }}>
      <div style={{ display: "flex", alignItems: "center", gap: 8, marginBottom: 6 }}>
        <FileText size={14} color={teal} />
        <h2 style={{ fontSize: 13, fontWeight: 700, margin: 0, letterSpacing: 0.3, textTransform: "uppercase", color: muted }}>Company Brief · From Company Website</h2>
      </div>
      <p data-testid="website-brief-disclaimer" style={{ fontSize: 11.5, color: muted, lineHeight: 1.5, margin: "0 0 12px" }}>
        These are quoted claims from the company's own website, not independently verified. Recruiting analysis is kept separate in the BDM Angle section.
      </p>
      {!brief ? (
        <div data-testid="website-brief-null" style={{ fontSize: 12.5, color: muted, padding: "10px 12px", borderRadius: 8, background: bg, border: `1px dashed ${border}` }}>
          This board was generated before the website brief existed. Regenerating this board with Refresh will populate the Company Brief.
        </div>
      ) : (
        <>
          <div data-testid="website-brief-meta" style={{ fontSize: 11, color: muted, marginBottom: 12 }}>
            {brief.pagesReviewed} {brief.pagesReviewed === 1 ? "page" : "pages"} reviewed · Retrieved {fmt(brief.retrievedAt)}
          </div>
          <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(min(100%, 300px), 1fr))", gap: 10 }}>
            {ORDER.map((key) => {
              const s = brief.sections.find((x) => x.key === key);
              const findings = s && s.status === "website_stated" ? s.findings : [];
              return (
                <div key={key} data-testid={`brief-section-${key}`} style={{ background: bg, border: `1px solid ${border}`, borderLeft: `3px solid ${findings.length ? teal : gold}`, borderRadius: 8, padding: "10px 12px", minWidth: 0 }}>
                  <div style={{ fontSize: 11, fontWeight: 700, color: teal, letterSpacing: 0.5, textTransform: "uppercase", marginBottom: 6 }}>{s?.title || TITLES[key]}</div>
                  {findings.length === 0 ? (
                    <div data-testid={`brief-missing-${key}`} style={{ fontSize: 12.5, color: muted, fontStyle: "italic" }}>{NOT_STATED}</div>
                  ) : (
                    <div style={{ display: "grid", gap: 10 }}>
                      {findings.map((f, i) => (
                        <figure key={i} data-testid={`brief-finding-${key}-${i}`} style={{ margin: 0 }}>
                          <blockquote style={{ margin: 0, fontSize: 12.5, color: text, lineHeight: 1.55, overflowWrap: "anywhere" }}>
                            &ldquo;{f.excerpt}&rdquo;
                          </blockquote>
                          <figcaption style={{ fontSize: 10.5, color: muted, marginTop: 4, display: "grid", gap: 2, overflowWrap: "anywhere" }}>
                            <a href={f.sourceUrl} target="_blank" rel="noreferrer" data-testid={`brief-source-${key}-${i}`} style={{ color: teal, textDecoration: "none", display: "inline-flex", gap: 4, alignItems: "center" }}>
                              <ExternalLink size={10} /> {f.sourcePath || f.sourceUrl}
                            </a>
                            <span data-testid={`brief-retrieved-${key}-${i}`}>Retrieved {fmt(f.retrievedAt)}</span>
                            {f.publishedAt && <span data-testid={`brief-published-${key}-${i}`}>Published by site {fmt(f.publishedAt)}</span>}
                          </figcaption>
                        </figure>
                      ))}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </>
      )}
    </section>
  );
}
