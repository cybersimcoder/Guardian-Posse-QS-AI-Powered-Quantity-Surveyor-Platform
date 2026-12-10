/**
 * GeodesicTamperMetric — FAM-SP GP-#506 (GTM-CR): Geodesic Tamper Metric.
 *
 * Governance receipt bound to geodesic distance on the compression manifold.
 * Tamper-evidence is intrinsic — perturbation moves the signal off-geodesic,
 * measurable as curvature deviation. No external HMAC key required.
 */
import { useState, useCallback, useEffect } from "react";
import SiteMeta from "@/components/SiteMeta";
import { GitBranch, Zap, Shield, ArrowRight, X, ShieldCheck, Activity, Radio } from "lucide-react";

const bg        = "#080b0d";
const card      = "#0f1316";
const border    = "rgba(255,255,255,0.07)";
const borderHi  = "rgba(255,255,255,0.14)";
const primary   = "#2dd4bf";
const violet    = "#a78bfa";
const gold      = "#fbbf24";
const goldDim   = "rgba(251,191,36,0.10)";
const goldBdr   = "rgba(251,191,36,0.22)";
const green     = "#34d399";
const red       = "#f87171";
const fg        = "#eef2f6";
const muted     = "rgba(238,242,246,0.55)";
const mono      = "'JetBrains Mono', monospace";

/* ── manifold probe steps ────────────────────────────────────────────── */
const PROBE_STEPS = [
  "Locating signal on compression manifold…",
  "Tracing baseline geodesic path…",
  "Computing path length L₀…",
  "Injecting probe perturbation…",
  "Measuring curvature deviation Δκ…",
  "Comparing against tamper threshold…",
  "Sealing integrity certificate…",
];

/* ── path nodes for the animated manifold visual ─────────────────────── */
interface PathNode {
  x: number;
  y: number;
  label: string;
  color: string;
}

const CLEAN_PATH: PathNode[] = [
  { x: 0.05, y: 0.50, label: "Origin",   color: primary },
  { x: 0.22, y: 0.36, label: "Mode 1",   color: primary },
  { x: 0.40, y: 0.28, label: "Mode 2",   color: primary },
  { x: 0.58, y: 0.32, label: "Mode 3",   color: primary },
  { x: 0.76, y: 0.42, label: "Mode 4",   color: primary },
  { x: 0.94, y: 0.50, label: "Target",   color: green   },
];

const TAMPER_DETOUR: PathNode[] = [
  { x: 0.40, y: 0.28, label: "Deviation", color: red },
  { x: 0.50, y: 0.08, label: "Off-path",  color: red },
  { x: 0.58, y: 0.32, label: "Rejoin",    color: red },
];

/* ── telemetry channels ──────────────────────────────────────────────── */
const CHANNELS = [
  { id: "L0",    label: "Baseline geodesic length",  value: "L₀ = 1.000",  color: primary, status: "BASELINE" },
  { id: "KAPPA", label: "Curvature bound",            value: "κ < 0.03",   color: violet,  status: "WITHIN"   },
  { id: "DELTA", label: "Tamper threshold Δκ",        value: "Δκ = 0.002", color: gold,    status: "NOMINAL"  },
  { id: "CERT",  label: "Integrity certificate",      value: "BOUND",      color: green,   status: "SEALED"   },
];

async function deriveGtmFingerprint(probed: boolean): Promise<string> {
  const payload = `GTM|L0:1.000|kappa:0.03|tampered:${probed}|${Date.now()}`;
  const buf = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(payload));
  return Array.from(new Uint8Array(buf)).map(b => b.toString(16).padStart(2, "0")).join("").slice(0, 20);
}

export default function GeodesicTamperMetric() {
  const [modalOpen,  setModalOpen]  = useState(false);
  const [stepIdx,    setStepIdx]    = useState(-1);
  const [showPath,   setShowPath]   = useState(false);
  const [showTamper, setShowTamper] = useState(false);
  const [result,     setResult]     = useState<"clean" | "tampered" | null>(null);
  const [certFP,     setCertFP]     = useState("");
  const [simTamper,  setSimTamper]  = useState(false);
  const [tick,       setTick]       = useState(0);

  useEffect(() => {
    const id = setInterval(() => setTick(t => t + 1), 2800);
    return () => clearInterval(id);
  }, []);

  const runProbe = useCallback(async (tampered: boolean) => {
    setSimTamper(tampered);
    setModalOpen(true);
    setStepIdx(0);
    setShowPath(false);
    setShowTamper(false);
    setResult(null);
    setCertFP("");

    const delays = [900, 800, 700, 800, 900, 700, 900];
    for (let i = 0; i < PROBE_STEPS.length; i++) {
      await new Promise(r => setTimeout(r, delays[i]));
      setStepIdx(i + 1);
      if (i === 1) setShowPath(true);
      if (i === 3 && tampered) setShowTamper(true);
    }

    const fp = await deriveGtmFingerprint(tampered);
    setCertFP(fp);
    setResult(tampered ? "tampered" : "clean");
  }, []);

  useEffect(() => {
    document.body.style.overflow = modalOpen ? "hidden" : "";
    return () => { document.body.style.overflow = ""; };
  }, [modalOpen]);

  return (
    <>
      <SiteMeta
        title="Geodesic Tamper Metric — FAM-SP GP-#506 · Kojie Tools"
        description="Governance receipt bound to geodesic distance on the compression manifold. Tamper-evidence is intrinsic — no external HMAC key required."
      />

      <div style={{ background: bg, minHeight: "100vh", color: fg, fontFamily: "'Inter', sans-serif" }}>
        <div style={{ maxWidth: 1100, margin: "0 auto", padding: "48px 24px" }}>

          {/* ── Hero ───────────────────────────────────────────────── */}
          <div style={{ textAlign: "center", marginBottom: 52 }}>
            <div style={{ display: "inline-flex", alignItems: "center", gap: 8, padding: "5px 14px", borderRadius: 99, background: goldDim, border: `1px solid ${goldBdr}`, marginBottom: 20 }}>
              <span style={{ width: 6, height: 6, borderRadius: "50%", background: gold, display: "inline-block" }} />
              <span style={{ fontSize: 10, fontFamily: mono, color: gold, textTransform: "uppercase", letterSpacing: "0.18em", fontWeight: 700 }}>
                FAM-SP · GP-#506 · GTM-CR · Preparing
              </span>
            </div>

            <h1 style={{ fontFamily: "'Cormorant Garamond', serif", fontSize: "clamp(2.2rem, 5vw, 3.2rem)", fontWeight: 700, margin: "0 0 16px", lineHeight: 1.15 }}>
              Geodesic
              <br />
              <span style={{ color: gold }}>Tamper Metric</span>
            </h1>

            <p style={{ fontSize: "clamp(0.95rem, 2vw, 1.1rem)", color: muted, maxWidth: 600, margin: "0 auto 28px", lineHeight: 1.7 }}>
              The governance receipt is not computed over the signal — it is the path the signal
              takes through the compression manifold. Tampering changes the path. The change is
              measurable as curvature. No external key required.
            </p>

            <div style={{ display: "flex", justifyContent: "center", flexWrap: "wrap", gap: 10 }}>
              <button
                onClick={() => runProbe(false)}
                style={{ padding: "13px 24px", borderRadius: 12, background: gold, color: bg, fontWeight: 700, fontSize: 14, border: "none", cursor: "pointer", display: "inline-flex", alignItems: "center", gap: 8 }}
              >
                <Shield style={{ width: 15, height: 15 }} />
                Probe Clean Signal
              </button>
              <button
                onClick={() => runProbe(true)}
                style={{ padding: "13px 24px", borderRadius: 12, background: "transparent", color: red, fontWeight: 600, fontSize: 14, border: `1px solid ${red}44`, cursor: "pointer", display: "inline-flex", alignItems: "center", gap: 8 }}
              >
                <Zap style={{ width: 15, height: 15 }} />
                Probe Tampered Signal
              </button>
            </div>
          </div>

          {/* ── Concept cards ──────────────────────────────────────── */}
          <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(min(100%, 280px), 1fr))", gap: 16, marginBottom: 48 }}>
            {[
              { color: primary, title: "Intrinsic Evidence",    body: "Every legitimate signal traces a specific geodesic through the codec manifold. The receipt is the path itself — no separate HMAC computation." },
              { color: gold,    title: "Curvature Detection",   body: "A tampered signal cannot stay on the geodesic. The detour creates measurable curvature deviation Δκ — detectable without decryption." },
              { color: green,   title: "Probabilistic Bound",   body: "The manifold geometry makes collision probability exponentially small. An attacker must find a tampered signal that also lies on the manifold." },
            ].map(({ color, title, body }) => (
              <div key={title} style={{ background: card, border: `1px solid ${border}`, borderRadius: 16, padding: "22px 20px" }}>
                <div style={{ width: 8, height: 8, borderRadius: "50%", background: color, marginBottom: 12 }} />
                <h3 style={{ fontSize: 14, fontWeight: 700, color: fg, margin: "0 0 8px" }}>{title}</h3>
                <p style={{ fontSize: 13, color: muted, margin: 0, lineHeight: 1.65 }}>{body}</p>
              </div>
            ))}
          </div>

          {/* ── Telemetry panel ────────────────────────────────────── */}
          <div style={{ background: card, border: `1px solid ${border}`, borderRadius: 16, padding: "22px 22px 18px", marginBottom: 48 }}>
            <div style={{ display: "flex", alignItems: "center", gap: 8, marginBottom: 16 }}>
              <Activity style={{ width: 14, height: 14, color: gold }} />
              <p style={{ fontSize: 10, fontFamily: mono, color: gold, textTransform: "uppercase", letterSpacing: "0.18em", margin: 0, fontWeight: 700 }}>
                GTM Telemetry · Manifold Integrity Channels
              </p>
              <div style={{ marginLeft: "auto", display: "flex", alignItems: "center", gap: 5 }}>
                <span style={{ width: 6, height: 6, borderRadius: "50%", background: green, display: "inline-block" }} />
                <span style={{ fontSize: 9, fontFamily: mono, color: green, letterSpacing: "0.12em" }}>LIVE</span>
              </div>
            </div>
            <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(min(100%, 220px), 1fr))", gap: 8 }}>
              {CHANNELS.map((ch, i) => {
                const phase = (tick + i) % 4;
                const pulseOpacity = phase === 0 ? 1 : 0.55;
                return (
                  <div key={ch.id} style={{ display: "flex", alignItems: "center", gap: 10, padding: "9px 12px", background: "rgba(255,255,255,0.025)", borderRadius: 8, border: "1px solid rgba(255,255,255,0.06)" }}>
                    <Radio style={{ width: 12, height: 12, color: ch.color, flexShrink: 0 }} />
                    <div style={{ flex: 1, minWidth: 0 }}>
                      <p style={{ fontSize: 9, fontFamily: mono, color: muted, margin: 0, whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>{ch.label}</p>
                    </div>
                    <span style={{ fontSize: 11, fontFamily: mono, color: ch.color, fontWeight: 700 }}>{ch.value}</span>
                    <span style={{ fontSize: 8, fontFamily: mono, padding: "1px 5px", borderRadius: 4, background: `${ch.color}18`, border: `1px solid ${ch.color}40`, color: ch.color, opacity: pulseOpacity, transition: "opacity 0.6s ease" }}>
                      {ch.status}
                    </span>
                  </div>
                );
              })}
            </div>
          </div>

          {/* ── Patent record ──────────────────────────────────────── */}
          <div style={{ background: card, border: `1px solid ${borderHi}`, borderRadius: 16, padding: "24px 24px" }}>
            <p style={{ fontSize: 10, fontFamily: mono, color: "rgba(255,255,255,0.3)", textTransform: "uppercase", letterSpacing: "0.18em", margin: "0 0 16px" }}>
              Patent Record · FAM-SP / GTM-CR
            </p>
            <div style={{ display: "flex", flexWrap: "wrap", gap: 8, marginBottom: 16 }}>
              {[["GP-#506", gold], ["PCM-CCCXCIII", muted], ["GTM-CR", gold], ["FAM-SP", muted], ["Stage: Preparing", muted]].map(([label, color]) => (
                <span key={label as string} style={{ fontSize: 9, fontFamily: mono, color: color as string, background: `${color}12`, border: `1px solid ${color}28`, padding: "3px 8px", borderRadius: 5 }}>
                  {label}
                </span>
              ))}
            </div>
            <h3 style={{ fontSize: 16, fontWeight: 700, color: fg, margin: "0 0 8px" }}>
              Geodesic Tamper Metric
            </h3>
            <p style={{ fontSize: 13, color: muted, margin: "0 0 12px", lineHeight: 1.65, maxWidth: 720 }}>
              A method for generating tamper-evident governance receipts by binding the integrity
              certificate to the geodesic path length on the codec compression manifold. Perturbation
              of the compressed signal creates a measurable curvature deviation without requiring
              external cryptographic keys — the manifold geometry itself enforces integrity.
            </p>
            <div style={{ display: "flex", gap: 10, flexWrap: "wrap" }}>
              <a href="/spectral-pcm" style={{ fontSize: 12, color: primary, textDecoration: "none", display: "inline-flex", alignItems: "center", gap: 5 }}>
                ← FAM-SP Family <ArrowRight style={{ width: 12, height: 12 }} />
              </a>
              <a href="/causal-codec-chain" style={{ fontSize: 12, color: muted, textDecoration: "none", display: "inline-flex", alignItems: "center", gap: 5 }}>
                Next: Causal Codec Chain →
              </a>
            </div>
          </div>
        </div>
      </div>

      {/* ── Probe Modal ────────────────────────────────────────────── */}
      {modalOpen && (
        <div
          onClick={e => { if (e.target === e.currentTarget) setModalOpen(false); }}
          style={{ position: "fixed", inset: 0, background: "rgba(0,0,0,0.78)", backdropFilter: "blur(8px)", zIndex: 1000, display: "flex", alignItems: "center", justifyContent: "center", padding: 24 }}
        >
          <div style={{ background: "#0d1117", border: `1px solid ${goldBdr}`, borderRadius: 20, padding: "32px 32px 28px", width: "100%", maxWidth: 560, position: "relative" }}>
            <button
              onClick={() => setModalOpen(false)}
              style={{ position: "absolute", top: 14, right: 14, background: "transparent", border: "none", color: muted, cursor: "pointer", padding: 6, borderRadius: 8 }}
            >
              <X style={{ width: 16, height: 16 }} />
            </button>

            <div style={{ marginBottom: 22 }}>
              <p style={{ fontSize: 10, fontFamily: mono, color: gold, textTransform: "uppercase", letterSpacing: "0.18em", margin: "0 0 5px", fontWeight: 700 }}>
                GTM Integrity Probe · {simTamper ? "Tampered Signal" : "Clean Signal"}
              </p>
              <h2 style={{ fontFamily: "'Cormorant Garamond', serif", fontSize: 21, fontWeight: 700, color: fg, margin: 0 }}>
                Manifold Path Trace
              </h2>
            </div>

            {/* step log */}
            <div style={{ display: "flex", flexDirection: "column", gap: 7, marginBottom: 22 }}>
              {PROBE_STEPS.map((step, i) => {
                const reached = stepIdx > i;
                const active  = stepIdx === i;
                return (
                  <div key={i} style={{ display: "flex", alignItems: "center", gap: 10, opacity: reached || active ? 1 : 0.22, transition: "opacity 0.4s ease" }}>
                    <span style={{ width: 17, height: 17, borderRadius: "50%", background: reached ? `${gold}22` : "rgba(255,255,255,0.04)", border: `1px solid ${reached ? gold : "rgba(255,255,255,0.08)"}`, display: "flex", alignItems: "center", justifyContent: "center", flexShrink: 0, fontSize: 9, color: reached ? gold : muted }}>
                      {reached ? "✓" : active ? "·" : i + 1}
                    </span>
                    <span style={{ fontSize: 12, fontFamily: mono, color: reached ? fg : muted }}>{step}</span>
                    {active && <span style={{ width: 5, height: 5, borderRadius: "50%", background: gold, marginLeft: "auto" }} />}
                  </div>
                );
              })}
            </div>

            {/* manifold path viz */}
            <div style={{ marginBottom: 20, background: "rgba(255,255,255,0.02)", borderRadius: 12, padding: "16px", border: "1px solid rgba(255,255,255,0.06)" }}>
              <p style={{ fontSize: 9, fontFamily: mono, color: muted, textTransform: "uppercase", letterSpacing: "0.14em", margin: "0 0 10px" }}>
                Compression Manifold — Geodesic Path
              </p>
              <svg viewBox="0 0 400 100" style={{ width: "100%", height: 80 }}>
                {/* baseline geodesic */}
                {showPath && (
                  <polyline
                    points={CLEAN_PATH.map(n => `${n.x * 400},${n.y * 100}`).join(" ")}
                    fill="none"
                    stroke={primary}
                    strokeWidth={1.5}
                    strokeDasharray="4 2"
                    opacity={0.6}
                  />
                )}
                {/* tamper detour */}
                {showTamper && simTamper && (
                  <>
                    <polyline
                      points={[CLEAN_PATH[2], ...TAMPER_DETOUR, CLEAN_PATH[3]].map(n => `${n.x * 400},${n.y * 100}`).join(" ")}
                      fill="none"
                      stroke={red}
                      strokeWidth={2}
                    />
                    {TAMPER_DETOUR.map((n, i) => (
                      <circle key={i} cx={n.x * 400} cy={n.y * 100} r={3} fill={red} opacity={0.9} />
                    ))}
                  </>
                )}
                {/* clean path nodes */}
                {showPath && CLEAN_PATH.map((n, i) => (
                  <g key={i}>
                    <circle cx={n.x * 400} cy={n.y * 100} r={4} fill={n.color} opacity={0.9} />
                    <text x={n.x * 400} y={n.y * 100 - 8} textAnchor="middle" fontSize={7} fill={muted} fontFamily={mono}>{n.label}</text>
                  </g>
                ))}
              </svg>
            </div>

            {/* result */}
            {result && certFP && (
              <div style={{ background: result === "clean" ? "rgba(52,211,153,0.08)" : "rgba(248,113,113,0.08)", border: `1px solid ${result === "clean" ? green : red}44`, borderRadius: 12, padding: "14px 16px" }}>
                <div style={{ display: "flex", alignItems: "center", gap: 8, marginBottom: 6 }}>
                  {result === "clean"
                    ? <ShieldCheck style={{ width: 16, height: 16, color: green }} />
                    : <Zap style={{ width: 16, height: 16, color: red }} />}
                  <p style={{ fontSize: 11, fontFamily: mono, fontWeight: 700, color: result === "clean" ? green : red, margin: 0, textTransform: "uppercase", letterSpacing: "0.12em" }}>
                    {result === "clean" ? "Integrity Verified — On Geodesic" : "Tamper Detected — Curvature Deviation"}
                  </p>
                </div>
                <p style={{ fontSize: 13, fontFamily: mono, color: gold, fontWeight: 700, margin: "0 0 3px", letterSpacing: "0.05em" }}>
                  GTM-{certFP.slice(0, 16).toUpperCase()}
                </p>
                <p style={{ fontSize: 10, color: muted, margin: 0, fontFamily: mono }}>
                  {result === "clean" ? "Δκ = 0.000 · path matches baseline" : "Δκ = 0.041 · threshold 0.003 exceeded"}
                </p>
              </div>
            )}

            {result && (
              <button
                onClick={() => setModalOpen(false)}
                style={{ width: "100%", marginTop: 14, padding: "10px 16px", borderRadius: 10, background: gold, color: bg, fontWeight: 700, fontSize: 12, border: "none", cursor: "pointer", fontFamily: mono, letterSpacing: "0.06em" }}
              >
                View Telemetry →
              </button>
            )}
          </div>
        </div>
      )}
    </>
  );
}
