import { useEffect } from "react";
import { ArrowRight, ExternalLink } from "lucide-react";

const teal = "#00c8a0";
const gold = "#d4a843";
const bg = "#080b0d";
const card = "#0f1316";
const border = "rgba(255,255,255,0.08)";
const muted = "rgba(255,255,255,0.72)";
const text = "rgba(255,255,255,0.92)";

// The full Jobs / Lead Finder / Pipeline experience moved to the Talent
// Scout app, where Lead Finder + Pipeline now live behind the sign-in wall
// (protects Apollo / Hunter credits) while the public Job Board remains
// open for browsing. This page is a thin landing card so existing
// /kojie-tools/recruiting bookmarks still resolve.
const TARGET = "/talent-scout/jobs";

export default function Recruiting() {
  // Auto-redirect after a short pause so the user can see why we sent them
  // somewhere new, but doesn't have to click. Bypass via ?stay=1 for the
  // rare case someone wants to read the explainer.
  useEffect(() => {
    const stay = new URLSearchParams(window.location.search).get("stay");
    if (stay) return;
    const t = setTimeout(() => { window.location.href = TARGET; }, 2500);
    return () => clearTimeout(t);
  }, []);

  return (
    <div style={{ background: bg, color: text, minHeight: "100vh", padding: "24px 28px" }}>
      <div style={{ maxWidth: 720, margin: "60px auto 0" }}>
        <div style={{ fontSize: 12.5, letterSpacing: "0.2em", color: teal, marginBottom: 6 }}>
          MOVED &middot; RECRUITING
        </div>
        <h1 style={{
          fontFamily: "'Cormorant Garamond', serif", fontSize: 36, fontWeight: 500,
          margin: "0 0 14px", lineHeight: 1.15,
        }}>
          Recruiting now lives in <em style={{ color: gold }}>Talent Scout</em>.
        </h1>
        <p style={{ color: muted, fontSize: 14, lineHeight: 1.6, margin: "0 0 18px" }}>
          The Job Board is still public — browse and post freely. The Lead Finder and Pipeline
          now sit behind sign-in to protect Apollo / Hunter credits and keep your candidate data
          private. Redirecting in a moment…
        </p>
        <div style={{ background: card, border: `1px solid ${border}`, borderRadius: 12, padding: 18, display: "grid", gap: 10 }}>
          <a
            href={TARGET}
            style={{
              display: "inline-flex", alignItems: "center", justifyContent: "space-between",
              padding: "12px 16px", borderRadius: 10,
              background: teal, color: "#001310", border: "none",
              fontWeight: 600, fontSize: 14, textDecoration: "none",
            }}
          >
            <span>Open Job Board (public)</span>
            <ArrowRight size={16} />
          </a>
          <a
            href="/talent-scout/app/finder"
            style={{
              display: "inline-flex", alignItems: "center", justifyContent: "space-between",
              padding: "12px 16px", borderRadius: 10,
              background: "transparent", color: text, border: `1px solid ${border}`,
              fontWeight: 600, fontSize: 14, textDecoration: "none",
            }}
          >
            <span>Open Lead Finder (sign-in required)</span>
            <ExternalLink size={14} />
          </a>
          <a
            href="/talent-scout/app/pipeline"
            style={{
              display: "inline-flex", alignItems: "center", justifyContent: "space-between",
              padding: "12px 16px", borderRadius: 10,
              background: "transparent", color: text, border: `1px solid ${border}`,
              fontWeight: 600, fontSize: 14, textDecoration: "none",
            }}
          >
            <span>Open Pipeline (sign-in required)</span>
            <ExternalLink size={14} />
          </a>
        </div>
        <p style={{ color: muted, fontSize: 12.5, marginTop: 14 }}>
          Note: your existing recruiting data was scoped to this browser&rsquo;s local storage,
          which is per-app. Talent Scout starts a fresh workspace — re-pull boards or import
          contacts as needed.
        </p>
      </div>
    </div>
  );
}
