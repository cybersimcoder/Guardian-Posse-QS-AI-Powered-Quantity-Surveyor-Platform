import { useState } from "react";
import { usePcmChain } from "@/context/PcmChainContext";

const teal = "#00E5FF";
const gold = "#F2A900";
const bg = "rgba(5,14,26,0.92)";
const border = "rgba(0,229,255,0.28)";
const muted = "rgba(255,255,255,0.42)";
const fg = "rgba(255,255,255,0.82)";
const mono = "'JetBrains Mono', ui-monospace, monospace";

function fmt(ts: number) {
  return new Date(ts).toISOString().slice(11, 23);
}

function fmtDelta(ms: number) {
  if (ms < 1000) return `${ms}ms`;
  return `${(ms / 1000).toFixed(1)}s`;
}

export function PcmReceiptChip() {
  const { latestEvent, chainHead, events } = usePcmChain();
  const [open, setOpen] = useState(false);

  if (!latestEvent) return null;

  return (
    <div
      style={{
        position: "fixed",
        bottom: 20,
        right: 20,
        zIndex: 60,
        fontFamily: mono,
        fontSize: 10,
        letterSpacing: "0.04em",
        userSelect: "none",
      }}
    >
      {open && (
        <div
          style={{
            marginBottom: 8,
            background: bg,
            border: `1px solid ${border}`,
            borderRadius: 8,
            padding: "12px 14px",
            width: 320,
            backdropFilter: "blur(12px)",
            WebkitBackdropFilter: "blur(12px)",
            boxShadow: `0 0 24px rgba(0,229,255,0.08)`,
          }}
        >
          <div style={{ color: teal, fontWeight: 700, letterSpacing: "0.12em", marginBottom: 10, fontSize: 9 }}>
            ⬡ PCM-CRTA EVIDENCE CHAIN
          </div>

          <Row label="CRTA tag" value={latestEvent.tag} color={teal} />
          <Row label="full tag" value={latestEvent.fullTag.slice(0, 32) + "…"} />
          <Row label="chain head" value={chainHead} color={gold} />
          <Row label="route" value={latestEvent.label} />
          <Row label="issued" value={fmt(latestEvent.timestamp)} />
          <Row label="Δ since prev" value={fmtDelta(latestEvent.delta)} />
          <Row label="chain depth" value={String(events.length)} />

          <div style={{ borderTop: `1px solid ${border}`, marginTop: 10, paddingTop: 8 }}>
            <div style={{ color: muted, fontSize: 9, lineHeight: 1.5 }}>
              Browser-side HMAC-SHA-256 chain.<br />
              Tag = sign(prevTag ‖ route ‖ ts).<br />
              Chain head = SHA-256(fullTag)[0…7].
            </div>
          </div>

          <div style={{ borderTop: `1px solid rgba(167,139,250,0.2)`, marginTop: 10, paddingTop: 8 }}>
            <div style={{ color: "#a78bfa", fontSize: 9, fontWeight: 700, letterSpacing: "0.12em", marginBottom: 6 }}>
              ⬡ FEEDS NUCLEUS BRIDGE FAMILIES
            </div>
            {[
              { code: "FAM-FC", receipt: "FCGR-CR", note: "per-navigation CRTA tag → full chain audit evidence" },
              { code: "FAM-AG2", receipt: "AGGR-CR", note: "AI consensus receipt per calculation → AI governance record" },
            ].map(f => (
              <div key={f.code} style={{ display: "flex", justifyContent: "space-between", gap: 8, marginBottom: 4 }}>
                <span style={{ color: "rgba(167,139,250,0.6)", fontSize: 9 }}>{f.code} → {f.receipt}</span>
                <span style={{ color: "rgba(255,255,255,0.3)", fontSize: 8, textAlign: "right", maxWidth: 160 }}>{f.note}</span>
              </div>
            ))}
            <a href="/guardianposse-grid/governance-spine"
              style={{ color: "rgba(167,139,250,0.5)", fontSize: 8, textDecoration: "none", display: "block", marginTop: 4 }}>
              Governance Spine (FAM-XD root) →
            </a>
          </div>
        </div>
      )}

      <button
        onClick={() => setOpen((v) => !v)}
        style={{
          display: "flex",
          alignItems: "center",
          gap: 8,
          background: bg,
          border: `1px solid ${border}`,
          borderRadius: 6,
          padding: "5px 10px",
          cursor: "pointer",
          color: fg,
          fontFamily: mono,
          fontSize: 10,
          letterSpacing: "0.04em",
          backdropFilter: "blur(10px)",
          WebkitBackdropFilter: "blur(10px)",
          boxShadow: open ? `0 0 16px rgba(0,229,255,0.14)` : undefined,
          transition: "box-shadow 0.2s",
        }}
      >
        <span style={{ color: teal, fontSize: 11 }}>⬡</span>
        <span style={{ color: teal, fontWeight: 700 }}>PCM-CRTA</span>
        <span style={{ color: muted }}>·</span>
        <span style={{ color: fg, fontFamily: mono }}>{latestEvent.tag}</span>
        <span style={{ color: muted }}>·</span>
        <span style={{ color: gold }}>chain:{chainHead}</span>
        <span style={{ color: muted, fontSize: 8, marginLeft: 2 }}>{open ? "▲" : "▼"}</span>
      </button>
    </div>
  );
}

function Row({
  label,
  value,
  color,
}: {
  label: string;
  value: string;
  color?: string;
}) {
  return (
    <div style={{ display: "flex", justifyContent: "space-between", gap: 8, marginBottom: 4 }}>
      <span style={{ color: muted, flexShrink: 0 }}>{label}</span>
      <span
        style={{
          color: color ?? fg,
          fontWeight: color ? 700 : 400,
          textAlign: "right",
          wordBreak: "break-all",
          fontFamily: mono,
        }}
      >
        {value}
      </span>
    </div>
  );
}
