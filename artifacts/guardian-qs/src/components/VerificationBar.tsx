// ─────────────────────────────────────────────────────────────────────────────
// Guardian QS · VerificationBar — the "math menu bar" shared visually with
// Kojie Tools. It sits directly under the global navigation.
//
// LAYOUT INVARIANTS — must hold so the bar NEVER overlays the page title:
//   • Each row is single line always. `flex-wrap` is FORBIDDEN — a 2nd row of
//     links is the #1 cause of title overlap. Use `overflow-x-auto` as the
//     fallback when content genuinely cannot fit.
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
  // Keep these values in lockstep with Kojie Tools' verification bar. The
  // shared cyan/gold treatment is the visual bridge between both products.
  const teal = "#00E5FF";
  const gold = "#F2A900";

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
           .gqs-nucleus-about-dot,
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
            onClick={() => navigate("/nucleus-codec-attestation")}
            className="gqs-link"
            style={{ color: "#a78bfa" }}
            title="Nucleus codec attestation and receipt path"
            data-testid="link-nucleus"
          >
            Nucleus →
          </button>
          <span className="gqs-dot gqs-nucleus-about-dot">·</span>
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

      {/* Row 2 — compact receipt path, matching Kojie Tools' PCM strip.
          This names the available receipt paths; the actual receipt value is
          rendered by NucleusCodecPanel after a successful encode. */}
      <div
        className="mx-auto flex items-center gap-2.5 px-4 py-1 max-w-[1600px] overflow-x-auto scrollbar-hide"
        style={{ scrollbarWidth: "none" }}
      >
        <span style={{ color: teal, fontWeight: 700, letterSpacing: "0.12em", fontSize: 9, flexShrink: 0 }}>
          ⬡ PCM CHAIN
        </span>
        <span className="gqs-dot">·</span>
        <span style={{ color: "rgba(255,255,255,0.42)", fontSize: 9, flexShrink: 0 }}>
          receipt paths:
        </span>
        <span
          className="rounded px-1.5 py-0.5"
          style={{
            color: teal,
            background: "rgba(0,229,255,0.10)",
            border: "1px solid rgba(0,229,255,0.30)",
            fontSize: 9,
            letterSpacing: "0.05em",
            flexShrink: 0,
          }}
        >
          CRTA
        </span>
        <span
          className="rounded px-1.5 py-0.5"
          style={{
            color: gold,
            background: "rgba(242,169,0,0.08)",
            border: "1px solid rgba(242,169,0,0.25)",
            fontSize: 9,
            letterSpacing: "0.05em",
            flexShrink: 0,
          }}
        >
          CDOC-CR
        </span>
        <span style={{ color: "rgba(255,255,255,0.42)", fontSize: 9, flexShrink: 0 }}>
          Nucleus-governed
        </span>
        <span className="gqs-dot">·</span>
        <button
          onClick={() => navigate("/nucleus-codec-attestation")}
          className="gqs-link"
          style={{ color: "#a78bfa", fontSize: 9 }}
          data-testid="link-receipt-path"
        >
          inspect receipt path →
        </button>
      </div>
    </div>
  );
}
