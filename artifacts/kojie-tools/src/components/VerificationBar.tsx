import { useLocation } from "wouter";
import { ToolsMenu } from "./ToolsMenu";

export function VerificationBar() {
  const [, navigate] = useLocation();
  const teal = "#00c8a0";
  const gold = "#d4a843";
  const bg = "rgba(0,0,0,0.55)";
  const border = "rgba(0,200,160,0.18)";
  const muted = "rgba(255,255,255,0.42)";
  const fg = "rgba(255,255,255,0.78)";

  return (
    <div
      style={{
        position: "sticky",
        top: 64,
        zIndex: 40,
        background: bg,
        borderBottom: `1px solid ${border}`,
        backdropFilter: "blur(8px)",
        WebkitBackdropFilter: "blur(8px)",
        fontFamily: "'JetBrains Mono', ui-monospace, monospace",
        fontSize: 10.5,
        letterSpacing: "0.04em",
        color: fg,
      }}
      data-testid="verification-bar"
    >
      <style>{`@keyframes vasPulse{0%,100%{opacity:1;transform:scale(1)}50%{opacity:.45;transform:scale(.85)}}`}</style>
      <div
        style={{
          maxWidth: "100%",
          padding: "6px 16px",
          display: "flex",
          alignItems: "center",
          justifyContent: "space-between",
          gap: 16,
          flexWrap: "wrap",
        }}
      >
        <div style={{ display: "flex", alignItems: "center", gap: 14, flexWrap: "wrap", minWidth: 0 }}>
          <span style={{ display: "inline-flex", alignItems: "center", gap: 7 }}>
            <span style={{ width: 7, height: 7, borderRadius: "50%", background: teal, boxShadow: `0 0 8px ${teal}`, animation: "vasPulse 1.6s ease-in-out infinite" }} />
            <span style={{ color: teal, fontWeight: 700, letterSpacing: "0.14em" }}>VERIFIED AI</span>
          </span>
          <span style={{ color: muted }}>·</span>
          <span><span style={{ color: gold, fontWeight: 700 }}>4×</span> agent consensus</span>
          <span style={{ color: muted }}>·</span>
          <span>CV ≤ <span style={{ color: fg, fontWeight: 700 }}>1.0%</span></span>
          <span style={{ color: muted }}>·</span>
          <span>Fleiss' κ ≥ <span style={{ color: fg, fontWeight: 700 }}>0.75</span></span>
          <span style={{ color: muted }}>·</span>
          <span>sha256 receipted</span>
        </div>
        <div style={{ display: "flex", alignItems: "center", gap: 10, flexShrink: 0 }}>
          <button
            onClick={() => navigate("/math-verification")}
            style={{ background: "transparent", border: "none", color: teal, cursor: "pointer", fontFamily: "inherit", fontSize: 10.5, fontWeight: 700, letterSpacing: "0.04em", padding: 0 }}
            data-testid="link-math-layer"
          >
            Math layer →
          </button>
          <span style={{ color: muted }}>·</span>
          <ToolsMenu />
          <span style={{ color: muted }}>·</span>
          <button
            onClick={() => navigate("/audit-trail")}
            style={{ background: "transparent", border: "none", color: gold, cursor: "pointer", fontFamily: "inherit", fontSize: 10.5, fontWeight: 700, letterSpacing: "0.04em", padding: 0 }}
            data-testid="link-audit-chain"
          >
            Audit chain →
          </button>
          <span style={{ color: muted }}>·</span>
          <button
            onClick={() => navigate("/trust")}
            style={{ background: "transparent", border: "none", color: teal, cursor: "pointer", fontFamily: "inherit", fontSize: 10.5, fontWeight: 700, letterSpacing: "0.04em", padding: 0 }}
            data-testid="link-trust"
          >
            Trust →
          </button>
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
    </div>
  );
}
