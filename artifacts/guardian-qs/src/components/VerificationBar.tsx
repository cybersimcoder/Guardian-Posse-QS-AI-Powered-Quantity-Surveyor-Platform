// Company navigation is shared with Kojie Tools. The operational records row
// remains separate and scrollable on phones.
// Sticky top clears MobileHeader at 56px; desktop has no header offset.

import { useLocation } from "wouter";
import { CompanyNav } from "@workspace/brand-tokens/company-nav";

export function VerificationBar() {
  const [location, navigate] = useLocation();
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
        .gqs-link{background:transparent;border:none;cursor:pointer;font:inherit;padding:0;white-space:nowrap}
        .gqs-link:hover{text-decoration:underline}
        /* Facts strip — only show on lg+ where there's room */
      `}</style>
      <CompanyNav base={import.meta.env.BASE_URL} current={location} compact />

      {/* Row 2 — compact receipt path, matching Kojie Tools' PCM strip.
          This names the available receipt paths; the actual receipt value is
          rendered by NucleusCodecPanel after a successful encode. */}
      <div
        className="mx-auto flex items-center gap-2.5 px-4 py-1 max-w-[1600px] overflow-x-auto scrollbar-hide"
        style={{ scrollbarWidth: "none" }}
      >
        <span style={{ color: teal, fontWeight: 700, letterSpacing: "0.12em", fontSize: 9, flexShrink: 0 }}>
          VERIFICATION RECORDS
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
