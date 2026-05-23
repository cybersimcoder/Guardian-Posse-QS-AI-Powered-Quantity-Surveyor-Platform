// ─────────────────────────────────────────────────────────────────────────────
// Kojie · VerificationBar — the "math menu bar" that sits directly under Nav.
//
// LAYOUT INVARIANTS:
//   • Sticky offset is bound to `--nav-h` (defined globally in index.css) so a
//     change to nav height never silently introduces a gap or overlap.
//   • The bar height itself is exposed as `--vas-h` so `<html>` can derive
//     `scroll-padding-top` and anchor jumps clear both bars cleanly.
//   • Below `lg` the long left-side facts strip collapses to a compact badge —
//     the bar stays single-line on tablet/mobile and never crashes into the
//     page title beneath it.
// ─────────────────────────────────────────────────────────────────────────────

import { useLocation } from "wouter";
import { ToolsMenu } from "./ToolsMenu";

export function VerificationBar() {
  const [, navigate] = useLocation();
  const teal = "#00c8a0";
  const gold = "#d4a843";

  return (
    <div
      className="vas-bar sticky z-40 backdrop-blur-md print:hidden"
      style={{
        top: "var(--nav-h, 64px)",
        background: "rgba(8, 12, 18, 0.78)",
        borderBottom: "1px solid rgba(0,200,160,0.20)",
        fontFamily: "'JetBrains Mono', ui-monospace, monospace",
        fontSize: 13,
        letterSpacing: "0.04em",
        color: "rgba(255,255,255,0.82)",
      }}
      data-testid="verification-bar"
    >
      <style>{`
        @keyframes vasPulse{0%,100%{opacity:1;transform:scale(1)}50%{opacity:.45;transform:scale(.85)}}
        .vas-dot{color:rgba(255,255,255,0.55)}
        .vas-fact{display:none}
        @media (min-width:1024px){ .vas-fact{display:inline} }
        .vas-link{background:transparent;border:none;cursor:pointer;font-family:inherit;font-size:13px;font-weight:700;letter-spacing:.04em;padding:0}
        .vas-link:hover{filter:brightness(1.18)}
        /* Mobile <640px: hide secondary destinations so the bar never page-overflows */
        @media (max-width:639px){
          [data-testid="link-audit-chain"], [data-testid="link-trust"]{display:none}
          [data-testid="link-audit-chain"] + .vas-dot,
          [data-testid="link-trust"]      + .vas-dot{display:none}
        }
      `}</style>
      <div
        className="mx-auto flex items-center justify-between gap-3 px-4 py-1.5 max-w-[1600px] overflow-x-auto scrollbar-hide"
        style={{ scrollbarWidth: "none" }}
      >
        {/* Left: VERIFIED AI badge (always shown) + facts strip (lg+ only) */}
        <div className="flex items-center gap-3 min-w-0 shrink-0">
          <span style={{ display: "inline-flex", alignItems: "center", gap: 6 }}>
            <span style={{ width: 7, height: 7, borderRadius: "50%", background: teal, boxShadow: `0 0 8px ${teal}`, animation: "vasPulse 1.6s ease-in-out infinite" }} />
            <span style={{ color: teal, fontWeight: 700, letterSpacing: "0.14em" }}>VERIFIED AI</span>
          </span>
          <span className="vas-fact vas-dot">·</span>
          <span className="vas-fact"><span style={{ color: gold, fontWeight: 700 }}>4×</span> agent consensus</span>
          <span className="vas-fact vas-dot">·</span>
          <span className="vas-fact">CV ≤ <span style={{ color: "#fff", fontWeight: 700 }}>1.0%</span></span>
          <span className="vas-fact vas-dot">·</span>
          <span className="vas-fact">Fleiss' κ ≥ <span style={{ color: "#fff", fontWeight: 700 }}>0.75</span></span>
          <span className="vas-fact vas-dot">·</span>
          <span className="vas-fact">sha256 receipted</span>
        </div>

        {/* Right: navigational links — always single line, never wrap */}
        <div className="flex items-center gap-2.5 shrink-0 whitespace-nowrap">
          <button onClick={() => navigate("/math-verification")} className="vas-link" style={{ color: teal }} data-testid="link-math-layer">
            Verified math →
          </button>
          <span className="vas-dot">·</span>
          <ToolsMenu />
          <span className="vas-dot">·</span>
          <button onClick={() => navigate("/audit-trail")} className="vas-link" style={{ color: gold }} data-testid="link-audit-chain">
            sha256 receipts →
          </button>
          <span className="vas-dot">·</span>
          <button onClick={() => navigate("/trust")} className="vas-link" style={{ color: teal }} data-testid="link-trust">
            Trust & QA →
          </button>
          <span className="vas-dot hidden sm:inline">·</span>
          <button onClick={() => navigate("/about")} className="vas-link hidden sm:inline-block" style={{ color: "rgba(255,255,255,0.82)" }} data-testid="link-about">
            About Kojie →
          </button>
        </div>
      </div>
    </div>
  );
}
