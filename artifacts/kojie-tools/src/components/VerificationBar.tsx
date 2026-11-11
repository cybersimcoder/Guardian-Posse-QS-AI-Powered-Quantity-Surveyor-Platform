import { useLocation } from "wouter";
import { usePcmChain } from "@/context/PcmChainContext";

const teal  = "#00E5FF";
const gold  = "#F2A900";
const bg    = "rgba(0,0,0,0.55)";
const border= "rgba(0,229,255,0.18)";
const muted = "rgba(255,255,255,0.42)";
const fg    = "rgba(255,255,255,0.78)";
const mono  = "'JetBrains Mono', ui-monospace, monospace";

function stripLabel(label: string) {
  if (!label || label === "/") return "home";
  return label.replace(/^\//, "").replace(/-/g, " ").slice(0, 18);
}

function fmtDelta(ms: number) {
  if (ms < 1000) return `${ms}ms`;
  return `${(ms / 1000).toFixed(1)}s`;
}

export function VerificationBar() {
  const [, navigate] = useLocation();
  const { events, chainHead } = usePcmChain();

  const visible = events.slice(0, 3);

  return (
    <div
      style={{
        position: "sticky",
        top: 56,
        zIndex: 40,
        background: bg,
        borderBottom: `1px solid ${border}`,
        backdropFilter: "blur(8px)",
        WebkitBackdropFilter: "blur(8px)",
        fontFamily: mono,
        fontSize: 10.5,
        letterSpacing: "0.04em",
        color: fg,
      }}
      data-testid="verification-bar"
    >
      <style>{`
        @keyframes vasPulse{0%,100%{opacity:1;transform:scale(1)}50%{opacity:.45;transform:scale(.85)}}
        @keyframes pcmSlideIn{from{opacity:0;transform:translateX(12px)}to{opacity:1;transform:translateX(0)}}
      `}</style>

      {/* Row 1 — compact platform navigation */}
      <div
        style={{
          padding: "6px 16px",
          display: "flex",
          alignItems: "center",
          justifyContent: "space-between",
          gap: 16,
          flexWrap: "nowrap",
          overflowX: "auto",
          borderBottom: `1px solid rgba(0,229,255,0.08)`,
        }}
      >
        <div style={{ display: "flex", alignItems: "center", gap: 10, flexShrink: 0 }}>
          <a
            href={`${import.meta.env.BASE_URL}audit-trail`}
            style={{ color: gold, textDecoration: "none", fontWeight: 700, letterSpacing: "0.04em" }}
            data-testid="link-audit-chain"
          >
            PCM Chain →
          </a>
          <span style={{ color: muted }}>·</span>
          <a
            href={`${import.meta.env.BASE_URL}trust`}
            style={{ color: teal, textDecoration: "none", fontWeight: 700, letterSpacing: "0.04em" }}
            data-testid="link-trust"
          >
            Trust →
          </a>
          <span style={{ color: muted }}>·</span>
          <a
            href="/guardianposse-grid/governance-spine"
            style={{ color: "#a78bfa", textDecoration: "none", fontWeight: 700, letterSpacing: "0.04em" }}
            title="Cross-artifact Nucleus receipt chain — FAM-XD root (GP-#504)"
          >
            Nucleus →
          </a>
          <span style={{ color: muted }}>·</span>
          <button
            onClick={() => navigate("/about")}
            style={{ background: "transparent", border: "none", color: fg, cursor: "pointer", fontFamily: "inherit", fontSize: 10.5, fontWeight: 700, letterSpacing: "0.04em", padding: 0 }}
            data-testid="link-about"
          >
            About →
          </button>
        </div>
      </div>

      {/* Row 2 — live PCM telemetry strip */}
      <div
        style={{
          padding: "4px 16px",
          display: "flex",
          alignItems: "center",
          gap: 10,
          minHeight: 26,
          overflowX: "auto",
        }}
      >
        <span style={{ color: teal, fontWeight: 700, letterSpacing: "0.12em", fontSize: 9, flexShrink: 0 }}>
          ⬡ PCM CHAIN
        </span>
        <span style={{ color: muted }}>·</span>
        <span style={{ color: muted, fontSize: 9, flexShrink: 0 }}>
          head: <span style={{ color: gold, fontWeight: 700 }}>{chainHead}</span>
        </span>
        <span style={{ color: muted }}>·</span>

        {visible.length === 0 && (
          <span style={{ color: muted, fontSize: 9 }}>initialising…</span>
        )}

        {visible.map((ev, i) => (
          <span
            key={ev.id}
            title={`fullTag: ${ev.fullTag}`}
            style={{
              display: "inline-flex",
              alignItems: "center",
              gap: 5,
              background: i === 0
                ? "rgba(0,229,255,0.10)"
                : "rgba(255,255,255,0.04)",
              border: `1px solid ${i === 0 ? "rgba(0,229,255,0.30)" : "rgba(255,255,255,0.08)"}`,
              borderRadius: 4,
              padding: "1px 7px",
              fontSize: 9,
              letterSpacing: "0.05em",
              flexShrink: 0,
              animation: i === 0 ? "pcmSlideIn 0.25s ease" : undefined,
              opacity: i === 0 ? 1 : i === 1 ? 0.7 : 0.45,
            }}
          >
            <span style={{ color: teal, fontWeight: 700 }}>{ev.tag}</span>
            <span style={{ color: muted }}>·</span>
            <span style={{ color: fg }}>{stripLabel(ev.label)}</span>
            {ev.delta > 0 && (
              <>
                <span style={{ color: muted }}>·</span>
                <span style={{ color: muted }}>Δ{fmtDelta(ev.delta)}</span>
              </>
            )}
          </span>
        ))}
      </div>
    </div>
  );
}
