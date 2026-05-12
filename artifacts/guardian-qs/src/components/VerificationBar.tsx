// ─────────────────────────────────────────────────────────────────────────────
// Guardian QS · VerificationBar — the "math menu bar" that sits directly under
// the mobile header (or at the top of the main column on desktop).
//
// LAYOUT INVARIANTS — must hold so the bar NEVER overlays the page title:
//   • Single line always. `flex-wrap` is FORBIDDEN — a 2nd row of links is the
//     #1 cause of title overlap. Use `overflow-x-auto` as the fallback when
//     content genuinely cannot fit (extremely narrow viewports).
//   • Sticky `top` is responsive: 0 on desktop (no mobile header above us),
//     56 on mobile (clear the 56px MobileHeader). Hard-coding a single value
//     leaves a phantom gap or causes the bar to stick mid-page on desktop.
//   • Below `lg` the long left-side facts strip collapses to just the
//     "VERIFIED AI" badge — the bar stays compact on tablet and never crashes
//     into the page title beneath it.
//   • Below `sm` the secondary destinations (Audit chain, Trust, About) hide
//     so the primary "Math layer →" link is always reachable on phones.
// ─────────────────────────────────────────────────────────────────────────────

import { useLocation } from "wouter";

export function VerificationBar() {
  const [, navigate] = useLocation();
  const teal = "#00c8a0";
  const gold = "#d4a843";

  return (
    <div
      className="gqs-vas sticky z-[39] backdrop-blur-md print:hidden shrink-0"
      style={{
        background: "rgba(0,0,0,0.55)",
        borderBottom: "1px solid rgba(0,200,160,0.18)",
        fontFamily: "'JetBrains Mono', ui-monospace, monospace",
        fontSize: 10.5,
        letterSpacing: "0.04em",
        color: "rgba(255,255,255,0.78)",
      }}
      data-testid="verification-bar"
    >
      <style>{`
        @keyframes vasPulse{0%,100%{opacity:1;transform:scale(1)}50%{opacity:.45;transform:scale(.85)}}
        /* Sticky offset: 0 on desktop (no header above), 56 on mobile (clear MobileHeader) */
        .gqs-vas{top:56px}
        @media (min-width:768px){ .gqs-vas{top:0} }
        .gqs-dot{color:rgba(255,255,255,0.42)}
        /* Facts strip — only show on lg+ where there's room */
        .gqs-fact{display:none}
        @media (min-width:1024px){ .gqs-fact{display:inline} }
        .gqs-link{background:transparent;border:none;cursor:pointer;font-family:inherit;font-size:10.5px;font-weight:700;letter-spacing:.04em;padding:0;text-decoration:none;white-space:nowrap}
        .gqs-link:hover{filter:brightness(1.18)}
        /* Mobile <640px: hide secondary destinations to keep "Math layer →" reachable */
        @media (max-width:639px){
          [data-testid="link-audit-chain"], [data-testid="link-trust"], [data-testid="link-about"]{display:none}
          [data-testid="link-audit-chain"] + .gqs-dot,
          [data-testid="link-trust"]      + .gqs-dot,
          [data-testid="link-about"]      + .gqs-dot{display:none}
        }
      `}</style>
      <div
        className="mx-auto flex items-center justify-between gap-3 px-4 py-1.5 max-w-[1600px] overflow-x-auto scrollbar-hide"
        style={{ scrollbarWidth: "none" }}
      >
        {/* Left: VERIFIED AI badge (always shown) + facts strip (lg+ only) */}
        <div className="flex items-center gap-3 min-w-0 shrink-0">
          <span style={{ display: "inline-flex", alignItems: "center", gap: 7 }}>
            <span style={{ width: 7, height: 7, borderRadius: "50%", background: teal, boxShadow: `0 0 8px ${teal}`, animation: "vasPulse 1.6s ease-in-out infinite" }} />
            <span style={{ color: teal, fontWeight: 700, letterSpacing: "0.14em" }}>VERIFIED AI</span>
          </span>
          <span className="gqs-fact gqs-dot">·</span>
          <span className="gqs-fact"><span style={{ color: gold, fontWeight: 700 }}>4×</span> agent consensus</span>
          <span className="gqs-fact gqs-dot">·</span>
          <span className="gqs-fact">CV ≤ <span style={{ color: "#fff", fontWeight: 700 }}>1.0%</span></span>
          <span className="gqs-fact gqs-dot">·</span>
          <span className="gqs-fact">Fleiss' κ ≥ <span style={{ color: "#fff", fontWeight: 700 }}>0.75</span></span>
          <span className="gqs-fact gqs-dot">·</span>
          <span className="gqs-fact">sha256 receipted</span>
        </div>

        {/* Right: navigational links — single line, never wrap */}
        <div className="flex items-center gap-2.5 shrink-0 whitespace-nowrap">
          <a
            href="https://kojie.works/kojie-tools/math-verification"
            target="_blank"
            rel="noreferrer"
            className="gqs-link"
            style={{ color: teal }}
            data-testid="link-math-layer"
          >
            Math layer →
          </a>
          <span className="gqs-dot">·</span>
          <a
            href="https://kojie.works/kojie-tools/audit-trail"
            target="_blank"
            rel="noreferrer"
            className="gqs-link"
            style={{ color: gold }}
            data-testid="link-audit-chain"
          >
            Audit chain →
          </a>
          <span className="gqs-dot">·</span>
          <a
            href="https://kojie.works/kojie-tools/trust"
            target="_blank"
            rel="noreferrer"
            className="gqs-link"
            style={{ color: teal }}
            data-testid="link-trust"
          >
            Trust →
          </a>
          <span className="gqs-dot">·</span>
          <button
            onClick={() => navigate("/about")}
            className="gqs-link"
            style={{ color: "rgba(255,255,255,0.82)" }}
            data-testid="link-about"
          >
            About →
          </button>
        </div>
      </div>
    </div>
  );
}
