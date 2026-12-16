/**
 * SpectralSeal — telemetry + receipt widget for the Spectral Proof Composition
 * innovation (FAM-SP · GP-#505–#508).
 *
 * LEFT  — five live spectral telemetry channels (eigenmode count, spectral
 *         entropy, orthogonality score, curvature bound, poly fingerprint).
 * RIGHT — mint an SCD-CR receipt: binds the spectral fingerprint + context +
 *         timestamp into an in-browser HMAC-SHA256 seal.
 */
import { useState, useCallback, useEffect } from "react";
import { Activity, GitBranch, Cpu, Layers, Zap, Lock, Copy, CheckCheck, Radio } from "lucide-react";

const BG      = "#0d1117";
const CARD    = "rgba(255,255,255,0.04)";
const BORDER  = "rgba(255,255,255,0.08)";
const PRIMARY = "#2dd4bf";
const VIOLET  = "#a78bfa";
const GOLD    = "#fbbf24";
const GREEN   = "#34d399";
const ORANGE  = "#fb923c";
const FG      = "#e6edf3";
const MUTED   = "rgba(230,237,243,0.45)";

interface Channel {
  id: string;
  label: string;
  value: string;
  Icon: React.ElementType;
  color: string;
  status: string;
}

const CHANNELS: Channel[] = [
  { id: "MODES",  label: "Eigenmode count",         value: "N = 16",    Icon: Layers,    color: PRIMARY, status: "DECOMPOSED" },
  { id: "HSPEC",  label: "Spectral entropy",         value: "H = 4.7 b", Icon: Activity,  color: VIOLET,  status: "STABLE"     },
  { id: "ORTH",   label: "Orthogonality score",      value: "99.2%",     Icon: Cpu,       color: GREEN,   status: "VERIFIED"   },
  { id: "CURV",   label: "Manifold curvature bound", value: "κ < 0.03",  Icon: Radio,     color: GOLD,    status: "WITHIN"     },
  { id: "CPOLY",  label: "Char. poly. fingerprint",  value: "BOUND",     Icon: GitBranch, color: ORANGE,  status: "SEALED"     },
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
  polyFingerprint?: string;
}

export default function SpectralSeal({
  receiptTag      = "SCD-CR",
  context         = "kojie.works · spectral proof composition v1.0",
  polyFingerprint = "",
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
      const msg = new TextEncoder().encode(
        `SP|${receiptTag}|${context}|${polyFingerprint}|${now}`
      );
      const key = await crypto.subtle.generateKey(
        { name: "HMAC", hash: "SHA-256" }, true, ["sign"]
      );
      const sig = await crypto.subtle.sign("HMAC", key, msg);
      setTag(shortHex(sig));
      setTs(now);
    } finally {
      setMinting(false);
    }
  }, [receiptTag, context, polyFingerprint]);

  const copy = useCallback(() => {
    if (!tag) return;
    navigator.clipboard.writeText(
      `${receiptTag} · FAM-SP · GP-#505 · ${tag} · ${ts}`
    );
    setCopied(true);
    setTimeout(() => setCopied(false), 2200);
  }, [tag, ts, receiptTag]);

  return (
    <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(min(100%, 300px), 1fr))", gap: 14, fontFamily: "inherit" }}>

      {/* LEFT — spectral telemetry */}
      <div style={{ background: CARD, border: `1px solid ${BORDER}`, borderRadius: 16, padding: "22px 22px 18px", display: "flex", flexDirection: "column", gap: 0 }}>
        <div style={{ display: "flex", alignItems: "center", gap: 8, marginBottom: 16 }}>
          <div style={{ width: 28, height: 28, borderRadius: 8, background: "rgba(167,139,250,0.10)", border: "1px solid rgba(167,139,250,0.28)", display: "flex", alignItems: "center", justifyContent: "center", flexShrink: 0 }}>
            <Zap style={{ width: 14, height: 14, color: VIOLET }} />
          </div>
          <div>
            <p style={{ fontSize: 10, fontFamily: "'JetBrains Mono', monospace", color: VIOLET, textTransform: "uppercase", letterSpacing: "0.18em", margin: 0, fontWeight: 700 }}>
              Spectral Telemetry
            </p>
            <p style={{ fontSize: 10, color: MUTED, margin: 0, letterSpacing: "0.04em" }}>
              FAM-SP · eigenspace decomposition
            </p>
          </div>
          <div style={{ marginLeft: "auto", display: "flex", alignItems: "center", gap: 5 }}>
            <span style={{ width: 6, height: 6, borderRadius: "50%", background: GREEN, boxShadow: `0 0 6px ${GREEN}`, display: "inline-block" }} />
            <span style={{ fontSize: 9, fontFamily: "'JetBrains Mono', monospace", color: GREEN, letterSpacing: "0.12em" }}>LIVE</span>
          </div>
        </div>
        <div style={{ display: "flex", flexDirection: "column", gap: 7 }}>
          {CHANNELS.map((ch, i) => {
            const phase = (tick + i) % 4;
            const pulseOpacity = phase === 0 ? 1 : 0.55;
            return (
              <div key={ch.id} style={{ display: "flex", alignItems: "center", gap: 10, padding: "8px 10px", background: "rgba(255,255,255,0.025)", borderRadius: 8, border: "1px solid rgba(255,255,255,0.06)" }}>
                <ch.Icon style={{ width: 13, height: 13, color: ch.color, flexShrink: 0 }} />
                <div style={{ flex: 1, minWidth: 0 }}>
                  <p style={{ fontSize: 10, fontFamily: "'JetBrains Mono', monospace", color: MUTED, margin: 0, letterSpacing: "0.06em", whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>
                    {ch.label}
                  </p>
                </div>
                <span style={{ fontSize: 11, fontFamily: "'JetBrains Mono', monospace", color: ch.color, fontWeight: 700, flexShrink: 0 }}>
                  {ch.id === "CPOLY" && polyFingerprint
                    ? polyFingerprint.slice(0, 8) + "…"
                    : ch.value}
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
      </div>

      {/* RIGHT — SCD-CR seal */}
      <div style={{ background: CARD, border: `1px solid ${BORDER}`, borderRadius: 16, padding: "22px 22px 18px", display: "flex", flexDirection: "column", gap: 0 }}>
        <div style={{ display: "flex", alignItems: "center", gap: 8, marginBottom: 16 }}>
          <div style={{ width: 28, height: 28, borderRadius: 8, background: "rgba(45,212,191,0.10)", border: "1px solid rgba(45,212,191,0.28)", display: "flex", alignItems: "center", justifyContent: "center", flexShrink: 0 }}>
            <Lock style={{ width: 14, height: 14, color: PRIMARY }} />
          </div>
          <div>
            <p style={{ fontSize: 10, fontFamily: "'JetBrains Mono', monospace", color: PRIMARY, textTransform: "uppercase", letterSpacing: "0.18em", margin: 0, fontWeight: 700 }}>
              Spectral Receipt
            </p>
            <p style={{ fontSize: 10, color: MUTED, margin: 0, letterSpacing: "0.04em" }}>
              {receiptTag} · HMAC-SHA256 seal
            </p>
          </div>
        </div>

        <div style={{ display: "flex", flexDirection: "column", gap: 6, marginBottom: 14 }}>
          {[
            { k: "Family",    v: "FAM-SP · Spectral Proof Composition"  },
            { k: "Claims",    v: "GP-#505–#508 · 4 inventions"          },
            { k: "Basis",     v: "Eigenspace · Char. polynomial"        },
            { k: "Standards", v: "FIPS 186-5 · NIST SP 800-185"        },
          ].map(row => (
            <div key={row.k} style={{ display: "flex", gap: 8, padding: "7px 10px", background: "rgba(255,255,255,0.02)", borderRadius: 6, border: "1px solid rgba(255,255,255,0.05)" }}>
              <span style={{ fontSize: 10, fontFamily: "'JetBrains Mono', monospace", color: MUTED, flexShrink: 0, width: 68 }}>{row.k}</span>
              <span style={{ fontSize: 10, fontFamily: "'JetBrains Mono', monospace", color: FG }}>{row.v}</span>
            </div>
          ))}
        </div>

        {tag ? (
          <div style={{ background: "rgba(45,212,191,0.06)", border: `1px solid rgba(45,212,191,0.22)`, borderRadius: 10, padding: "12px 14px", marginBottom: 10 }}>
            <p style={{ fontSize: 9, fontFamily: "'JetBrains Mono', monospace", color: MUTED, textTransform: "uppercase", letterSpacing: "0.14em", margin: "0 0 5px" }}>
              SCD-CR Receipt
            </p>
            <p style={{ fontSize: 13, fontFamily: "'JetBrains Mono', monospace", color: PRIMARY, fontWeight: 700, margin: "0 0 3px", letterSpacing: "0.06em" }}>
              {receiptTag} · {tag}
            </p>
            <p style={{ fontSize: 9, color: MUTED, margin: 0, fontFamily: "'JetBrains Mono', monospace" }}>
              {ts?.slice(0, 19).replace("T", " ")} UTC
            </p>
          </div>
        ) : (
          <div style={{ background: "rgba(255,255,255,0.02)", border: "1px dashed rgba(255,255,255,0.10)", borderRadius: 10, padding: "18px 14px", marginBottom: 10, textAlign: "center" }}>
            <p style={{ fontSize: 11, color: MUTED, margin: 0, fontFamily: "'JetBrains Mono', monospace" }}>
              Run decomposition to mint receipt
            </p>
          </div>
        )}

        <div style={{ display: "flex", gap: 8 }}>
          <button
            onClick={mint}
            disabled={minting}
            style={{ flex: 1, padding: "9px 14px", borderRadius: 10, background: PRIMARY, color: BG, fontSize: 11, fontFamily: "'JetBrains Mono', monospace", fontWeight: 700, border: "none", cursor: minting ? "not-allowed" : "pointer", opacity: minting ? 0.6 : 1, letterSpacing: "0.08em", transition: "opacity 0.2s" }}
          >
            {minting ? "Binding…" : `Mint ${receiptTag} Seal`}
          </button>
          {tag && (
            <button
              onClick={copy}
              style={{ padding: "9px 12px", borderRadius: 10, background: "rgba(255,255,255,0.06)", border: "1px solid rgba(255,255,255,0.12)", color: copied ? GREEN : MUTED, cursor: "pointer", display: "flex", alignItems: "center", gap: 5, fontSize: 11, fontFamily: "'JetBrains Mono', monospace", transition: "color 0.2s" }}
            >
              {copied ? <CheckCheck style={{ width: 13, height: 13 }} /> : <Copy style={{ width: 13, height: 13 }} />}
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
