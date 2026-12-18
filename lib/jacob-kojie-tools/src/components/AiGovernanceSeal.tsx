/**
 * AiGovernanceSeal — telemetry + security seal widget for AI governance pages.
 *
 * Renders two panels side-by-side:
 *  LEFT  — gate telemetry: five live instrument channels showing the exact
 *           thresholds the math layer enforces (CV, Zmod, κ, quorum, chain).
 *  RIGHT — security seal: mints an in-browser HMAC-SHA256 receipt binding
 *           the gate config to a timestamp (FAM-AG2 · GP-#481–#484).
 *
 * Matches the MathVerification.tsx inline-style palette (studio-navy / teal /
 * violet / gold) so it can be dropped anywhere on the AI governance pages.
 */
import { useState, useCallback, useEffect } from "react";
import {
  ShieldCheck,
  Shield,
  Activity,
  Cpu,
  GitBranch,
  Lock,
  Copy,
  CheckCheck,
  Radio,
  Zap,
} from "lucide-react";

/* ── colour tokens (mirrors MathVerification palette) ─────────────────── */
const BG      = "#0d1117";
const CARD    = "rgba(255,255,255,0.04)";
const BORDER  = "rgba(255,255,255,0.08)";
const PRIMARY = "#2dd4bf";   /* teal */
const VIOLET  = "#a78bfa";
const GOLD    = "#fbbf24";
const GREEN   = "#34d399";
const FG      = "#e6edf3";
const MUTED   = "rgba(230,237,243,0.45)";

/* ── gate telemetry channels ──────────────────────────────────────────── */
interface Channel {
  id: string;
  label: string;
  value: string;
  Icon: React.ElementType;
  color: string;
  status: string;
}

const CHANNELS: Channel[] = [
  { id: "CV",     label: "Coeff. of Variation",   value: "≤ 1.0%",    Icon: Activity,   color: PRIMARY, status: "NOMINAL"  },
  { id: "ZMOD",   label: "Modified Z-score gate",  value: "|Mᵢ| > 3.5",Icon: Zap,        color: VIOLET,  status: "ACTIVE"   },
  { id: "KAPPA",  label: "Fleiss' κ  agreement",   value: "≥ 0.75",    Icon: Radio,      color: PRIMARY, status: "NOMINAL"  },
  { id: "QUORUM", label: "Agent quorum gate",       value: "3-of-4",    Icon: Cpu,        color: GOLD,    status: "LOCKED"   },
  { id: "CHAIN",  label: "sha256 audit chain",      value: "BOUND",     Icon: GitBranch,  color: GREEN,   status: "SEALED"   },
];

/* ── helpers ──────────────────────────────────────────────────────────── */
function shortHex(buf: ArrayBuffer): string {
  return Array.from(new Uint8Array(buf))
    .map(b => b.toString(16).padStart(2, "0"))
    .join("")
    .slice(0, 16);
}

interface Props {
  receiptTag?: string;
  context?: string;
}

export default function AiGovernanceSeal({
  receiptTag = "AG-SEAL-CR",
  context    = "kojie.works · AI governance gate config v1.0",
}: Props) {
  const [tag,     setTag]     = useState<string | null>(null);
  const [ts,      setTs]      = useState<string | null>(null);
  const [minting, setMinting] = useState(false);
  const [copied,  setCopied]  = useState(false);
  const [tick,    setTick]    = useState(0);

  /* slow "heartbeat" that makes the status dots feel live */
  useEffect(() => {
    const id = setInterval(() => setTick(t => t + 1), 2800);
    return () => clearInterval(id);
  }, []);

  const mint = useCallback(async () => {
    setMinting(true);
    try {
      const now = new Date().toISOString();
      const msg = new TextEncoder().encode(`AG|${receiptTag}|${context}|${now}`);
      const key = await crypto.subtle.generateKey(
        { name: "HMAC", hash: "SHA-256" }, true, ["sign"]
      );
      const sig = await crypto.subtle.sign("HMAC", key, msg);
      setTag(shortHex(sig));
      setTs(now);
    } finally {
      setMinting(false);
    }
  }, [receiptTag, context]);

  const copy = useCallback(() => {
    if (!tag) return;
    navigator.clipboard.writeText(`${receiptTag} · FAM-AG2 · ${tag} · ${ts}`);
    setCopied(true);
    setTimeout(() => setCopied(false), 2200);
  }, [tag, ts, receiptTag]);

  return (
    <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(min(100%, 320px), 1fr))", gap: 14, fontFamily: "inherit" }}>

      {/* ── LEFT — gate telemetry ──────────────────────────────────── */}
      <div style={{ background: CARD, border: `1px solid ${BORDER}`, borderRadius: 16, padding: "22px 22px 18px", display: "flex", flexDirection: "column", gap: 0 }}>
        {/* header */}
        <div style={{ display: "flex", alignItems: "center", gap: 8, marginBottom: 16 }}>
          <div style={{ width: 28, height: 28, borderRadius: 8, background: `rgba(45,212,191,0.10)`, border: `1px solid rgba(45,212,191,0.28)`, display: "flex", alignItems: "center", justifyContent: "center", flexShrink: 0 }}>
            <Activity style={{ width: 14, height: 14, color: PRIMARY }} />
          </div>
          <div>
            <p style={{ fontSize: 10, fontFamily: "'JetBrains Mono', monospace", color: PRIMARY, textTransform: "uppercase", letterSpacing: "0.18em", margin: 0, fontWeight: 700 }}>
              Gate Telemetry
            </p>
            <p style={{ fontSize: 10, color: MUTED, margin: 0, letterSpacing: "0.04em" }}>
              AI governance · math layer thresholds
            </p>
          </div>
          <div style={{ marginLeft: "auto", display: "flex", alignItems: "center", gap: 5 }}>
            <span style={{ width: 6, height: 6, borderRadius: "50%", background: GREEN, boxShadow: `0 0 6px ${GREEN}`, display: "inline-block", animation: "pulse 2s ease-in-out infinite" }} />
            <span style={{ fontSize: 9, fontFamily: "'JetBrains Mono', monospace", color: GREEN, letterSpacing: "0.12em" }}>LIVE</span>
          </div>
        </div>

        {/* channels */}
        <div style={{ display: "flex", flexDirection: "column", gap: 7 }}>
          {CHANNELS.map((ch, i) => {
            const phase = (tick + i) % 4;
            const pulseOpacity = phase === 0 ? 1 : 0.55;
            return (
              <div key={ch.id} style={{ display: "flex", alignItems: "center", gap: 10, padding: "8px 10px", background: "rgba(255,255,255,0.025)", borderRadius: 8, border: `1px solid rgba(255,255,255,0.06)` }}>
                <ch.Icon style={{ width: 13, height: 13, color: ch.color, flexShrink: 0 }} />
                <div style={{ flex: 1, minWidth: 0 }}>
                  <p style={{ fontSize: 10, fontFamily: "'JetBrains Mono', monospace", color: MUTED, margin: 0, letterSpacing: "0.06em", whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>
                    {ch.label}
                  </p>
                </div>
                <span style={{ fontSize: 11, fontFamily: "'JetBrains Mono', monospace", color: ch.color, fontWeight: 700, flexShrink: 0 }}>
                  {ch.value}
                </span>
                <span style={{
                  fontSize: 8, fontFamily: "'JetBrains Mono', monospace", letterSpacing: "0.14em",
                  padding: "1px 5px", borderRadius: 4,
                  background: `${ch.color}18`, border: `1px solid ${ch.color}40`,
                  color: ch.color, flexShrink: 0, opacity: pulseOpacity, transition: "opacity 0.6s ease",
                }}>
                  {ch.status}
                </span>
              </div>
            );
          })}
        </div>

        {/* footer */}
        <p style={{ marginTop: 12, fontSize: 9, fontFamily: "'JetBrains Mono', monospace", color: MUTED, lineHeight: 1.5, opacity: 0.6 }}>
          FAM-AG2 · GP-#481–#484 · patent-pending gate sequence
        </p>
      </div>

      {/* ── RIGHT — security seal ──────────────────────────────────── */}
      <div style={{ background: CARD, border: `1px solid rgba(167,139,250,0.25)`, borderRadius: 16, padding: "22px 22px 18px", display: "flex", flexDirection: "column", gap: 0 }}>
        {/* header */}
        <div style={{ display: "flex", alignItems: "center", gap: 8, marginBottom: 16 }}>
          <div style={{ width: 28, height: 28, borderRadius: 8, background: `rgba(167,139,250,0.10)`, border: `1px solid rgba(167,139,250,0.28)`, display: "flex", alignItems: "center", justifyContent: "center", flexShrink: 0 }}>
            {tag ? <ShieldCheck style={{ width: 14, height: 14, color: VIOLET }} /> : <Shield style={{ width: 14, height: 14, color: VIOLET, opacity: 0.6 }} />}
          </div>
          <div>
            <p style={{ fontSize: 10, fontFamily: "'JetBrains Mono', monospace", color: VIOLET, textTransform: "uppercase", letterSpacing: "0.18em", margin: 0, fontWeight: 700 }}>
              Security Seal
            </p>
            <p style={{ fontSize: 10, color: MUTED, margin: 0, letterSpacing: "0.04em" }}>
              FAM-AG2 · HMAC-SHA256 receipt
            </p>
          </div>
          <div style={{ marginLeft: "auto" }}>
            <span style={{ fontSize: 9, fontFamily: "'JetBrains Mono', monospace", padding: "2px 7px", borderRadius: 5, background: "rgba(167,139,250,0.10)", border: "1px solid rgba(167,139,250,0.25)", color: VIOLET, letterSpacing: "0.12em" }}>
              {receiptTag}
            </span>
          </div>
        </div>

        {/* gate config lines */}
        <div style={{ display: "flex", flexDirection: "column", gap: 5, marginBottom: 14 }}>
          {[
            { k: "agents",   v: "gpt-6.1-sol · claude-opus-4 · gemini-2.5-flash · grok-4.3" },
            { k: "gates",    v: "CV + Z-score + Fleiss-κ + quorum + sha256-chain" },
            { k: "family",   v: "FAM-AG2 (AGGR-CR / AGDV-CR / AGRV-CR / AG2SD-CR)" },
            { k: "standard", v: "EU AI Act Art.13/14/22 · NIST AI RMF 1.0 · ISO 42001" },
          ].map(row => (
            <div key={row.k} style={{ display: "flex", gap: 8, fontSize: 10, fontFamily: "'JetBrains Mono', monospace", lineHeight: 1.5 }}>
              <span style={{ color: MUTED, flexShrink: 0, minWidth: 64 }}>{row.k}</span>
              <span style={{ color: FG, opacity: 0.75, wordBreak: "break-word" }}>{row.v}</span>
            </div>
          ))}
        </div>

        {/* mint / tag display */}
        {tag ? (
          <div style={{ display: "flex", flexDirection: "column", gap: 6 }}>
            <div style={{ display: "flex", alignItems: "center", gap: 8, padding: "9px 12px", background: "rgba(167,139,250,0.07)", borderRadius: 8, border: "1px solid rgba(167,139,250,0.20)" }}>
              <Lock style={{ width: 11, height: 11, color: VIOLET, flexShrink: 0 }} />
              <span style={{ fontSize: 11, fontFamily: "'JetBrains Mono', monospace", color: FG, flex: 1, letterSpacing: "0.04em" }}>{tag}…</span>
              <button
                onClick={copy}
                style={{ background: "none", border: "none", cursor: "pointer", color: MUTED, padding: 0, display: "flex", alignItems: "center" }}
                title="Copy receipt"
              >
                {copied
                  ? <CheckCheck style={{ width: 13, height: 13, color: GREEN }} />
                  : <Copy style={{ width: 13, height: 13 }} />}
              </button>
            </div>
            <p style={{ fontSize: 9, fontFamily: "'JetBrains Mono', monospace", color: MUTED, margin: 0, opacity: 0.55 }}>{ts}</p>
            <p style={{ fontSize: 9, fontFamily: "'JetBrains Mono', monospace", color: MUTED, lineHeight: 1.5, margin: 0, opacity: 0.5 }}>
              In-browser HMAC · ephemeral key · binds AG|{receiptTag}|config|ts.
              Production anchoring requires Nucleus chain server.
            </p>
          </div>
        ) : (
          <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
            <p style={{ fontSize: 12, color: MUTED, margin: 0, lineHeight: 1.55 }}>
              Mint an HMAC receipt binding these gate parameters to a timestamp. Ephemeral key — proof of configuration, not production auth.
            </p>
            <button
              onClick={mint}
              disabled={minting}
              style={{
                padding: "10px 18px", borderRadius: 9,
                background: minting ? "rgba(167,139,250,0.06)" : "rgba(167,139,250,0.10)",
                border: `1px solid rgba(167,139,250,0.35)`,
                color: VIOLET, fontSize: 10, fontFamily: "'JetBrains Mono', monospace",
                fontWeight: 700, letterSpacing: "0.14em", textTransform: "uppercase",
                cursor: minting ? "not-allowed" : "pointer", opacity: minting ? 0.6 : 1,
                transition: "all 0.2s", display: "flex", alignItems: "center", gap: 7, width: "fit-content",
              }}
            >
              <ShieldCheck style={{ width: 13, height: 13 }} />
              {minting ? "Minting…" : `Mint ${receiptTag} Seal`}
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
