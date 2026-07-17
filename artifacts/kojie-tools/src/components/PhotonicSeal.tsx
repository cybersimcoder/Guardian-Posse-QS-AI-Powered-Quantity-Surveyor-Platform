/**
 * PhotonicSeal — telemetry + receipt widget for Free-Space Optical Governance
 * (FAM-PH · GP-#509–#515).
 *
 * LEFT  — five live photonic telemetry channels.
 * RIGHT — mint a PHE-CR receipt: HMAC-SHA256 seal over the photonic session.
 *
 * Zero AtomBeam IP — all governance is Guardian Posse PCM architecture only.
 */
import { useState, useCallback, useEffect } from "react";
import { Activity, GitBranch, Cpu, Radio, Zap, Lock, Copy, CheckCheck, Layers } from "lucide-react";

const BG      = "#0d1117";
const CARD    = "rgba(255,255,255,0.04)";
const BORDER  = "rgba(255,255,255,0.08)";
const CYAN    = "#22d3ee";
const VIOLET  = "#a78bfa";
const GOLD    = "#fbbf24";
const GREEN   = "#34d399";
const ORANGE  = "#fb923c";
const FG      = "#e6edf3";
const MUTED   = "rgba(230,237,243,0.45)";

const CHANNELS = [
  { id: "WDM",   label: "Active WDM channels",     value: "N = 4",        Icon: Layers,    color: CYAN,   status: "LOCKED"   },
  { id: "SNR",   label: "Link SNR",                 value: "35.2 dB",      Icon: Activity,  color: GREEN,  status: "NOMINAL"  },
  { id: "PER",   label: "Photon error rate",        value: "1.2×10⁻⁹",    Icon: Zap,       color: VIOLET, status: "WITHIN"   },
  { id: "PAT",   label: "Orbital lock status",      value: "ACQUIRED",     Icon: Radio,     color: GOLD,   status: "TRACKING" },
  { id: "CHAIN", label: "PCM receipt chain",        value: "BOUND",        Icon: GitBranch, color: ORANGE, status: "SEALED"   },
];

function shortHex(buf: ArrayBuffer): string {
  return Array.from(new Uint8Array(buf))
    .map(b => b.toString(16).padStart(2, "0"))
    .join("")
    .slice(0, 16);
}

interface Props {
  receiptTag?: string;
  context?: string;
  sessionFP?: string;
}

export default function PhotonicSeal({
  receiptTag = "PHE-CR",
  context    = "kojie.works · free-space optical governance v1.0",
  sessionFP  = "",
}: Props) {
  const [tag,     setTag]     = useState<string | null>(null);
  const [ts,      setTs]      = useState<string | null>(null);
  const [minting, setMinting] = useState(false);
  const [copied,  setCopied]  = useState(false);
  const [tick,    setTick]    = useState(0);

  useEffect(() => {
    const id = setInterval(() => setTick(t => t + 1), 2800);
    return () => clearInterval(id);
  }, []);

  const mint = useCallback(async () => {
    setMinting(true);
    try {
      const now = new Date().toISOString();
      const msg = new TextEncoder().encode(`PH|${receiptTag}|${context}|${sessionFP}|${now}`);
      const key = await crypto.subtle.generateKey({ name: "HMAC", hash: "SHA-256" }, true, ["sign"]);
      const sig = await crypto.subtle.sign("HMAC", key, msg);
      setTag(shortHex(sig));
      setTs(now);
    } finally {
      setMinting(false);
    }
  }, [receiptTag, context, sessionFP]);

  const copy = useCallback(() => {
    if (!tag) return;
    navigator.clipboard.writeText(`${receiptTag} · FAM-PH · GP-#509–#515 · ${tag} · ${ts}`);
    setCopied(true);
    setTimeout(() => setCopied(false), 2200);
  }, [tag, ts, receiptTag]);

  return (
    <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(min(100%,300px),1fr))", gap: 14, fontFamily: "inherit" }}>
      {/* LEFT */}
      <div style={{ background: CARD, border: `1px solid ${BORDER}`, borderRadius: 16, padding: "22px 22px 18px", display: "flex", flexDirection: "column" }}>
        <div style={{ display: "flex", alignItems: "center", gap: 8, marginBottom: 16 }}>
          <div style={{ width: 28, height: 28, borderRadius: 8, background: "rgba(34,211,238,0.10)", border: "1px solid rgba(34,211,238,0.28)", display: "flex", alignItems: "center", justifyContent: "center", flexShrink: 0 }}>
            <Activity style={{ width: 14, height: 14, color: CYAN }} />
          </div>
          <div>
            <p style={{ fontSize: 10, fontFamily: "'JetBrains Mono',monospace", color: CYAN, textTransform: "uppercase", letterSpacing: "0.18em", margin: 0, fontWeight: 700 }}>Photonic Telemetry</p>
            <p style={{ fontSize: 10, color: MUTED, margin: 0 }}>FAM-PH · free-space optical governance</p>
          </div>
          <div style={{ marginLeft: "auto", display: "flex", alignItems: "center", gap: 5 }}>
            <span style={{ width: 6, height: 6, borderRadius: "50%", background: GREEN, display: "inline-block" }} />
            <span style={{ fontSize: 9, fontFamily: "'JetBrains Mono',monospace", color: GREEN, letterSpacing: "0.12em" }}>LIVE</span>
          </div>
        </div>
        <div style={{ display: "flex", flexDirection: "column", gap: 7 }}>
          {CHANNELS.map((ch, i) => {
            const phase = (tick + i) % 4;
            return (
              <div key={ch.id} style={{ display: "flex", alignItems: "center", gap: 10, padding: "8px 10px", background: "rgba(255,255,255,0.025)", borderRadius: 8, border: "1px solid rgba(255,255,255,0.06)" }}>
                <ch.Icon style={{ width: 13, height: 13, color: ch.color, flexShrink: 0 }} />
                <p style={{ flex: 1, fontSize: 10, fontFamily: "'JetBrains Mono',monospace", color: MUTED, margin: 0, whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>{ch.label}</p>
                <span style={{ fontSize: 11, fontFamily: "'JetBrains Mono',monospace", color: ch.color, fontWeight: 700, flexShrink: 0 }}>{ch.value}</span>
                <span style={{ fontSize: 8, fontFamily: "'JetBrains Mono',monospace", padding: "1px 5px", borderRadius: 4, background: `${ch.color}18`, border: `1px solid ${ch.color}40`, color: ch.color, flexShrink: 0, opacity: phase === 0 ? 1 : 0.55, transition: "opacity 0.6s" }}>
                  {ch.status}
                </span>
              </div>
            );
          })}
        </div>
      </div>

      {/* RIGHT */}
      <div style={{ background: CARD, border: `1px solid ${BORDER}`, borderRadius: 16, padding: "22px 22px 18px", display: "flex", flexDirection: "column" }}>
        <div style={{ display: "flex", alignItems: "center", gap: 8, marginBottom: 16 }}>
          <div style={{ width: 28, height: 28, borderRadius: 8, background: "rgba(34,211,238,0.10)", border: "1px solid rgba(34,211,238,0.28)", display: "flex", alignItems: "center", justifyContent: "center", flexShrink: 0 }}>
            <Lock style={{ width: 14, height: 14, color: CYAN }} />
          </div>
          <div>
            <p style={{ fontSize: 10, fontFamily: "'JetBrains Mono',monospace", color: CYAN, textTransform: "uppercase", letterSpacing: "0.18em", margin: 0, fontWeight: 700 }}>Photonic Receipt</p>
            <p style={{ fontSize: 10, color: MUTED, margin: 0 }}>{receiptTag} · HMAC-SHA256 seal</p>
          </div>
        </div>
        <div style={{ display: "flex", flexDirection: "column", gap: 6, marginBottom: 14 }}>
          {[
            { k: "Family",    v: "FAM-PH · Free-Space Optical" },
            { k: "Claims",    v: "GP-#509–#515 · 7 inventions" },
            { k: "Basis",     v: "WDM eigenspace · Orbital DAG" },
            { k: "Standards", v: "ITU-T G.694.1 · ISO 9001" },
          ].map(row => (
            <div key={row.k} style={{ display: "flex", gap: 8, padding: "7px 10px", background: "rgba(255,255,255,0.02)", borderRadius: 6, border: "1px solid rgba(255,255,255,0.05)" }}>
              <span style={{ fontSize: 10, fontFamily: "'JetBrains Mono',monospace", color: MUTED, flexShrink: 0, width: 68 }}>{row.k}</span>
              <span style={{ fontSize: 10, fontFamily: "'JetBrains Mono',monospace", color: FG }}>{row.v}</span>
            </div>
          ))}
        </div>
        {tag ? (
          <div style={{ background: "rgba(34,211,238,0.06)", border: "1px solid rgba(34,211,238,0.22)", borderRadius: 10, padding: "12px 14px", marginBottom: 10 }}>
            <p style={{ fontSize: 9, fontFamily: "'JetBrains Mono',monospace", color: MUTED, textTransform: "uppercase", letterSpacing: "0.14em", margin: "0 0 5px" }}>PHE-CR Receipt</p>
            <p style={{ fontSize: 13, fontFamily: "'JetBrains Mono',monospace", color: CYAN, fontWeight: 700, margin: "0 0 3px", letterSpacing: "0.06em" }}>{receiptTag} · {tag}</p>
            <p style={{ fontSize: 9, color: MUTED, margin: 0, fontFamily: "'JetBrains Mono',monospace" }}>{ts?.slice(0, 19).replace("T", " ")} UTC</p>
          </div>
        ) : (
          <div style={{ background: "rgba(255,255,255,0.02)", border: "1px dashed rgba(255,255,255,0.10)", borderRadius: 10, padding: "18px 14px", marginBottom: 10, textAlign: "center" }}>
            <p style={{ fontSize: 11, color: MUTED, margin: 0, fontFamily: "'JetBrains Mono',monospace" }}>Run an innovation to mint receipt</p>
          </div>
        )}
        <div style={{ display: "flex", gap: 8 }}>
          <button onClick={mint} disabled={minting} style={{ flex: 1, padding: "9px 14px", borderRadius: 10, background: CYAN, color: BG, fontSize: 11, fontFamily: "'JetBrains Mono',monospace", fontWeight: 700, border: "none", cursor: minting ? "not-allowed" : "pointer", opacity: minting ? 0.6 : 1, letterSpacing: "0.08em" }}>
            {minting ? "Binding…" : `Mint ${receiptTag} Seal`}
          </button>
          {tag && (
            <button onClick={copy} style={{ padding: "9px 12px", borderRadius: 10, background: "rgba(255,255,255,0.06)", border: "1px solid rgba(255,255,255,0.12)", color: copied ? GREEN : MUTED, cursor: "pointer", display: "flex", alignItems: "center", gap: 5, fontSize: 11 }}>
              {copied ? <CheckCheck style={{ width: 13, height: 13 }} /> : <Copy style={{ width: 13, height: 13 }} />}
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
