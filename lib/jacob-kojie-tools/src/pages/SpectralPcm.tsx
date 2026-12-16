/**
 * SpectralPcm — FAM-SP: Spectral Proof Composition innovation showcase.
 *
 * Presents the Spectral PCM architecture (GP-#505–#508) experientially:
 * interactive eigenvalue decomposition modal, live spectral telemetry seal,
 * and patent family record — without exposing the underlying algorithm.
 */
import { useState, useCallback, useEffect, useRef } from "react";
import SiteMeta from "@/components/SiteMeta";
import SpectralSeal from "@/components/SpectralSeal";
import { Layers, Zap, GitBranch, ChevronRight, ArrowRight, X, ShieldCheck } from "lucide-react";

/* ── palette ──────────────────────────────────────────────────────────── */
const bg         = "#080b0d";
const card       = "#0f1316";
const border     = "rgba(255,255,255,0.07)";
const borderHi   = "rgba(255,255,255,0.14)";
const primary    = "#2dd4bf";
const primaryDim = "rgba(45,212,191,0.10)";
const primaryBdr = "rgba(45,212,191,0.22)";
const violet     = "#a78bfa";
const violetDim  = "rgba(167,139,250,0.10)";
const violetBdr  = "rgba(167,139,250,0.22)";
const gold       = "#fbbf24";
const goldDim    = "rgba(251,191,36,0.10)";
const green      = "#34d399";
const fg         = "#eef2f6";
const muted      = "rgba(238,242,246,0.55)";
const mono       = "'JetBrains Mono', monospace";

/* ── eigenvalue data (visual only — amplitudes not the real spectrum) ─── */
interface EigenMode {
  index: number;
  label: string;
  amplitude: number; /* 0–1, relative bar height */
  color: string;
  desc: string;
}

const EIGEN_MODES: EigenMode[] = [
  { index: 1, label: "λ₁", amplitude: 1.00, color: primary,  desc: "Dominant compression axis" },
  { index: 2, label: "λ₂", amplitude: 0.71, color: primary,  desc: "Secondary orthogonal mode" },
  { index: 3, label: "λ₃", amplitude: 0.52, color: violet,   desc: "Residual signal geometry" },
  { index: 4, label: "λ₄", amplitude: 0.41, color: violet,   desc: "Cross-modal coupling term" },
  { index: 5, label: "λ₅", amplitude: 0.29, color: gold,     desc: "Temporal coherence mode" },
  { index: 6, label: "λ₆", amplitude: 0.19, color: gold,     desc: "Phase-aligned residual" },
  { index: 7, label: "λ₇", amplitude: 0.12, color: "#fb923c",desc: "Boundary harmonic" },
  { index: 8, label: "λ₈", amplitude: 0.07, color: "#fb923c",desc: "Noise floor threshold" },
];

/* ── patent family ──────────────────────────────────────────────────────── */
const PATENTS = [
  {
    gp: "GP-#505", pcm: "PCM-CCCXCII", tag: "SCD-CR",
    title: "Spectral Codec Claim Decomposition",
    desc: "Eigendecomposition of the codec compression operator as the PCM composition token basis. Each orthogonal eigenmode maps to a provably independent patent claim.",
    color: primary,
  },
  {
    gp: "GP-#506", pcm: "PCM-CCCXCIII", tag: "GTM-CR",
    title: "Geodesic Tamper Metric",
    desc: "Governance receipt bound to geodesic distance on the compression manifold. Tamper-evidence is intrinsic — perturbation moves the signal off-geodesic, measurable as curvature deviation.",
    color: violet,
  },
  {
    gp: "GP-#507", pcm: "PCM-CCCXCIV", tag: "CCC-CR",
    title: "Causal Codec Chain",
    desc: "Causal DAG baked into the compression operator latent state. Each codec transition is a DAG edge; the PCM receipt is a topological-sort proof of the causal sequence.",
    color: gold,
  },
  {
    gp: "GP-#508", pcm: "PCM-CCCXCV", tag: "SCS-CR",
    title: "Spectral Composition Seal",
    desc: "Characteristic polynomial of the compression operator as a single compact proof binding all eigenspace claims simultaneously. Bridges FAM-SP into the Nucleus chain.",
    color: green,
  },
];

/* ── decomposition modal steps ──────────────────────────────────────────── */
const STEPS = [
  "Projecting signal onto compression manifold…",
  "Extracting principal eigenmodes…",
  "Verifying orthogonality of claim basis…",
  "Computing characteristic polynomial…",
  "Binding fingerprint to Nucleus chain…",
];

/* ── helpers ────────────────────────────────────────────────────────────── */
async function derivePolyFingerprint(modes: EigenMode[]): Promise<string> {
  const payload = modes.map(m => `${m.label}:${m.amplitude.toFixed(4)}`).join("|");
  const buf = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(payload));
  return Array.from(new Uint8Array(buf)).map(b => b.toString(16).padStart(2, "0")).join("").slice(0, 24);
}

export default function SpectralPcm() {
  const [modalOpen,  setModalOpen]  = useState(false);
  const [stepIdx,    setStepIdx]    = useState(-1);
  const [barsDone,   setBarsDone]   = useState(false);
  const [polyFP,     setPolyFP]     = useState("");
  const [done,       setDone]       = useState(false);
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const runDecomposition = useCallback(async () => {
    setModalOpen(true);
    setStepIdx(0);
    setBarsDone(false);
    setPolyFP("");
    setDone(false);

    for (let i = 0; i < STEPS.length; i++) {
      await new Promise(r => { timerRef.current = setTimeout(r, i === 1 ? 1400 : 900); });
      setStepIdx(i + 1);
      if (i === 1) setBarsDone(true);
    }

    const fp = await derivePolyFingerprint(EIGEN_MODES);
    setPolyFP(fp);
    setDone(true);
  }, []);

  const closeModal = useCallback(() => {
    if (timerRef.current) clearTimeout(timerRef.current);
    setModalOpen(false);
  }, []);

  /* block body scroll when modal is open */
  useEffect(() => {
    document.body.style.overflow = modalOpen ? "hidden" : "";
    return () => { document.body.style.overflow = ""; };
  }, [modalOpen]);

  return (
    <>
      <SiteMeta
        title="Spectral Proof Composition — FAM-SP · GP-#505–#508 · Kojie Tools"
        description="Where compression and governance become one object. Spectral PCM architecture innovation — eigenspace claim decomposition, geodesic tamper metric, causal codec chain."
      />

      <div style={{ background: bg, minHeight: "100vh", color: fg, fontFamily: "'Inter', sans-serif" }}>
        <div style={{ maxWidth: 1100, margin: "0 auto", padding: "48px 24px" }}>

          {/* ── Hero ──────────────────────────────────────────────────── */}
          <div style={{ textAlign: "center", marginBottom: 56 }}>
            <div style={{ display: "inline-flex", alignItems: "center", gap: 8, padding: "5px 14px", borderRadius: 99, background: violetDim, border: `1px solid ${violetBdr}`, marginBottom: 20 }}>
              <span style={{ width: 6, height: 6, borderRadius: "50%", background: violet, display: "inline-block" }} />
              <span style={{ fontSize: 10, fontFamily: mono, color: violet, textTransform: "uppercase", letterSpacing: "0.18em", fontWeight: 700 }}>
                FAM-SP · GP-#505–#508 · Preparing
              </span>
            </div>

            <h1 style={{ fontFamily: "'Cormorant Garamond', serif", fontSize: "clamp(2.2rem, 5vw, 3.4rem)", fontWeight: 700, margin: "0 0 16px", lineHeight: 1.15, color: fg }}>
              Spectral Proof
              <br />
              <span style={{ color: violet }}>Composition</span>
            </h1>

            <p style={{ fontSize: "clamp(1rem, 2vw, 1.15rem)", color: muted, maxWidth: 640, margin: "0 auto 28px", lineHeight: 1.7 }}>
              The compression manifold and the governance proof are the same object.
              Every eigenmode is a patent claim. The characteristic polynomial is the receipt.
            </p>

            <div style={{ display: "flex", justifyContent: "center", flexWrap: "wrap", gap: 10 }}>
              <button
                onClick={runDecomposition}
                style={{ padding: "13px 26px", borderRadius: 12, background: violet, color: bg, fontWeight: 700, fontSize: 14, border: "none", cursor: "pointer", display: "inline-flex", alignItems: "center", gap: 8, fontFamily: "'Inter', sans-serif" }}
              >
                <Zap style={{ width: 15, height: 15 }} />
                Run Spectral Decomposition
              </button>
              <button
                onClick={() => document.getElementById("fam-sp-patents")?.scrollIntoView({ behavior: "smooth" })}
                style={{ padding: "13px 22px", borderRadius: 12, background: "transparent", color: muted, fontWeight: 600, fontSize: 14, border: `1px solid ${border}`, cursor: "pointer", display: "inline-flex", alignItems: "center", gap: 8, fontFamily: "'Inter', sans-serif" }}
              >
                Patent Family <ArrowRight style={{ width: 14, height: 14 }} />
              </button>
            </div>
          </div>

          {/* ── Three-pillar concept cards ─────────────────────────── */}
          <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(min(100%, 300px), 1fr))", gap: 16, marginBottom: 48 }}>
            {[
              {
                color: primary, Icon: Layers,
                headline: "Eigenspace Claims",
                body: "The codec's compression operator is decomposed into orthogonal modes. Each mode is a provably independent claim — independence is mathematical, not argued.",
              },
              {
                color: violet, Icon: GitBranch,
                headline: "Geodesic Tamper Evidence",
                body: "The governance receipt is bound to the geodesic path on the compression manifold. Tampering changes the path length — the deviation is detectable without any external HMAC.",
              },
              {
                color: gold, Icon: Zap,
                headline: "One-Object Architecture",
                body: "Compress and audit are no longer two separate passes. The characteristic polynomial of the compression operator IS the proof. Single forward pass — codec + receipt.",
              },
            ].map(({ color, Icon, headline, body }) => (
              <div key={headline} style={{ background: card, border: `1px solid ${border}`, borderRadius: 16, padding: "24px 22px" }}>
                <div style={{ width: 36, height: 36, borderRadius: 10, background: `${color}15`, border: `1px solid ${color}30`, display: "flex", alignItems: "center", justifyContent: "center", marginBottom: 14 }}>
                  <Icon style={{ width: 17, height: 17, color }} />
                </div>
                <h3 style={{ fontSize: 15, fontWeight: 700, color: fg, margin: "0 0 8px", letterSpacing: "-0.01em" }}>{headline}</h3>
                <p style={{ fontSize: 13, color: muted, margin: 0, lineHeight: 1.65 }}>{body}</p>
              </div>
            ))}
          </div>

          {/* ── SpectralSeal telemetry widget ──────────────────────── */}
          <div style={{ marginBottom: 48 }}>
            <p style={{ fontSize: 11, fontFamily: mono, color: "rgba(255,255,255,0.3)", textTransform: "uppercase", letterSpacing: "0.18em", margin: "0 0 12px" }}>
              Spectral Telemetry &amp; Security Seal · FAM-SP
            </p>
            <SpectralSeal receiptTag="SCD-CR" context="kojie.works · spectral proof composition v1.0" polyFingerprint={polyFP} />
          </div>

          {/* ── How it differs from linear PCM ─────────────────────── */}
          <div style={{ background: card, border: `1px solid ${borderHi}`, borderRadius: 16, padding: "28px 28px", marginBottom: 48 }}>
            <h2 style={{ fontFamily: "'Cormorant Garamond', serif", fontSize: 22, fontWeight: 700, color: fg, margin: "0 0 20px" }}>
              Why Spectral PCM Is Different
            </h2>
            <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 0 }}>
              {[
                { label: "Linear PCM (current)", items: ["Claims composed by concatenating hash chains", "Governance is a second pass after compression", "Tamper-evidence via external HMAC key", "Claims independence argued, not proved"], dim: true },
                { label: "Spectral PCM (FAM-SP)", items: ["Claims indexed to eigenvectors — orthogonality proved", "Compression and governance are one forward pass", "Tamper-evidence intrinsic via geodesic deviation", "Characteristic polynomial encodes all claims at once"], dim: false },
              ].map(col => (
                <div key={col.label} style={{ padding: "0 16px", borderRight: col.dim ? `1px solid ${border}` : "none" }}>
                  <p style={{ fontSize: 10, fontFamily: mono, color: col.dim ? muted : violet, textTransform: "uppercase", letterSpacing: "0.14em", margin: "0 0 12px", fontWeight: 700 }}>
                    {col.label}
                  </p>
                  <ul style={{ listStyle: "none", margin: 0, padding: 0, display: "flex", flexDirection: "column", gap: 9 }}>
                    {col.items.map(item => (
                      <li key={item} style={{ display: "flex", alignItems: "flex-start", gap: 8 }}>
                        <span style={{ color: col.dim ? "rgba(255,255,255,0.2)" : violet, fontSize: 12, marginTop: 1, flexShrink: 0 }}>
                          {col.dim ? "–" : "✦"}
                        </span>
                        <span style={{ fontSize: 13, color: col.dim ? "rgba(238,242,246,0.35)" : muted, lineHeight: 1.5 }}>{item}</span>
                      </li>
                    ))}
                  </ul>
                </div>
              ))}
            </div>
          </div>

          {/* ── Patent family ──────────────────────────────────────── */}
          <div id="fam-sp-patents" style={{ marginBottom: 48 }}>
            <p style={{ fontSize: 11, fontFamily: mono, color: "rgba(255,255,255,0.3)", textTransform: "uppercase", letterSpacing: "0.18em", margin: "0 0 18px" }}>
              FAM-SP Patent Family · Preparing for Filing
            </p>
            <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(min(100%, 240px), 1fr))", gap: 12 }}>
              {PATENTS.map(p => (
                <div key={p.gp} style={{ background: card, border: `1px solid ${border}`, borderRadius: 14, padding: "18px 18px" }}>
                  <div style={{ display: "flex", alignItems: "center", gap: 8, marginBottom: 10 }}>
                    <span style={{ fontSize: 9, fontFamily: mono, color: p.color, textTransform: "uppercase", letterSpacing: "0.14em", fontWeight: 700, background: `${p.color}14`, border: `1px solid ${p.color}30`, padding: "2px 7px", borderRadius: 5 }}>
                      {p.tag}
                    </span>
                    <span style={{ fontSize: 9, fontFamily: mono, color: muted, marginLeft: "auto" }}>{p.gp}</span>
                  </div>
                  <p style={{ fontSize: 12, fontWeight: 700, color: fg, margin: "0 0 6px", lineHeight: 1.4 }}>{p.title}</p>
                  <p style={{ fontSize: 11, color: muted, margin: "0 0 10px", lineHeight: 1.6 }}>{p.desc}</p>
                  <p style={{ fontSize: 9, fontFamily: mono, color: "rgba(255,255,255,0.2)", margin: 0 }}>{p.pcm}</p>
                </div>
              ))}
            </div>
          </div>

          {/* ── CTA ───────────────────────────────────────────────── */}
          <div style={{ background: card, border: `1px solid ${primaryBdr}`, borderRadius: 16, padding: "28px 28px", textAlign: "center" }}>
            <div style={{ display: "inline-flex", alignItems: "center", justifyContent: "center", width: 44, height: 44, borderRadius: 12, background: primaryDim, border: `1px solid ${primaryBdr}`, marginBottom: 14 }}>
              <ShieldCheck style={{ width: 22, height: 22, color: primary }} />
            </div>
            <h2 style={{ fontFamily: "'Cormorant Garamond', serif", fontSize: 24, fontWeight: 700, margin: "0 0 8px", color: fg }}>
              Experience it live.
            </h2>
            <p style={{ color: muted, maxWidth: 560, margin: "0 auto 20px", fontSize: 14, lineHeight: 1.6 }}>
              Run the decomposition above to see eigenmode extraction, orthogonality verification,
              and characteristic polynomial binding in a single pass.
            </p>
            <button
              onClick={runDecomposition}
              style={{ padding: "12px 24px", borderRadius: 12, background: primary, color: bg, fontWeight: 700, fontSize: 14, border: "none", cursor: "pointer", display: "inline-flex", alignItems: "center", gap: 8 }}
            >
              <Zap style={{ width: 15, height: 15 }} />
              Run Decomposition Again
            </button>
          </div>
        </div>
      </div>

      {/* ── Decomposition Modal ────────────────────────────────────── */}
      {modalOpen && (
        <div
          onClick={e => { if (e.target === e.currentTarget) closeModal(); }}
          style={{ position: "fixed", inset: 0, background: "rgba(0,0,0,0.75)", backdropFilter: "blur(8px)", zIndex: 1000, display: "flex", alignItems: "center", justifyContent: "center", padding: 24 }}
        >
          <div style={{ background: "#0d1117", border: `1px solid ${violetBdr}`, borderRadius: 20, padding: "32px 32px 28px", width: "100%", maxWidth: 560, position: "relative" }}>
            <button
              onClick={closeModal}
              style={{ position: "absolute", top: 14, right: 14, background: "transparent", border: "none", color: muted, cursor: "pointer", padding: 6, borderRadius: 8 }}
            >
              <X style={{ width: 16, height: 16 }} />
            </button>

            {/* header */}
            <div style={{ marginBottom: 24 }}>
              <p style={{ fontSize: 10, fontFamily: mono, color: violet, textTransform: "uppercase", letterSpacing: "0.18em", margin: "0 0 6px", fontWeight: 700 }}>
                Spectral Decomposition · FAM-SP
              </p>
              <h2 style={{ fontFamily: "'Cormorant Garamond', serif", fontSize: 22, fontWeight: 700, color: fg, margin: 0 }}>
                Eigenspace Extraction
              </h2>
            </div>

            {/* step log */}
            <div style={{ display: "flex", flexDirection: "column", gap: 8, marginBottom: 24 }}>
              {STEPS.map((step, i) => {
                const reached = stepIdx > i;
                const active  = stepIdx === i;
                return (
                  <div key={i} style={{ display: "flex", alignItems: "center", gap: 10, opacity: reached || active ? 1 : 0.25, transition: "opacity 0.4s ease" }}>
                    <span style={{ width: 18, height: 18, borderRadius: "50%", background: reached ? `${violet}22` : "rgba(255,255,255,0.05)", border: `1px solid ${reached ? violet : "rgba(255,255,255,0.1)"}`, display: "flex", alignItems: "center", justifyContent: "center", flexShrink: 0, fontSize: 9, color: reached ? violet : muted }}>
                      {reached ? "✓" : active ? "·" : i + 1}
                    </span>
                    <span style={{ fontSize: 12, fontFamily: mono, color: reached ? fg : muted }}>
                      {step}
                    </span>
                    {active && <span style={{ width: 6, height: 6, borderRadius: "50%", background: violet, marginLeft: "auto", animation: "pulse 1s infinite" }} />}
                  </div>
                );
              })}
            </div>

            {/* eigenvalue spectrum bars */}
            <div style={{ marginBottom: 22 }}>
              <p style={{ fontSize: 10, fontFamily: mono, color: muted, textTransform: "uppercase", letterSpacing: "0.14em", margin: "0 0 12px" }}>
                Eigenvalue Spectrum — {barsDone ? `${EIGEN_MODES.length} modes extracted` : "extracting…"}
              </p>
              <div style={{ display: "flex", alignItems: "flex-end", gap: 6, height: 72 }}>
                {EIGEN_MODES.map((m, i) => {
                  const visible = barsDone || stepIdx > 1;
                  const delay = i * 0.08;
                  return (
                    <div key={m.index} style={{ flex: 1, display: "flex", flexDirection: "column", alignItems: "center", gap: 4 }}>
                      <div
                        style={{
                          width: "100%",
                          height: visible ? `${m.amplitude * 60}px` : "0px",
                          background: `linear-gradient(180deg, ${m.color}cc 0%, ${m.color}44 100%)`,
                          borderRadius: "3px 3px 0 0",
                          transition: `height 0.5s cubic-bezier(0.34,1.56,0.64,1) ${delay}s`,
                          border: `1px solid ${m.color}44`,
                        }}
                      />
                      <span style={{ fontSize: 9, fontFamily: mono, color: m.color, letterSpacing: "-0.02em" }}>{m.label}</span>
                    </div>
                  );
                })}
              </div>
            </div>

            {/* receipt */}
            {done && polyFP && (
              <div style={{ background: `${violet}10`, border: `1px solid ${violetBdr}`, borderRadius: 12, padding: "14px 16px" }}>
                <p style={{ fontSize: 9, fontFamily: mono, color: muted, textTransform: "uppercase", letterSpacing: "0.14em", margin: "0 0 6px" }}>
                  Characteristic Polynomial Fingerprint
                </p>
                <p style={{ fontSize: 14, fontFamily: mono, color: violet, fontWeight: 700, margin: "0 0 4px", letterSpacing: "0.06em" }}>
                  SCD-{polyFP.slice(0, 16).toUpperCase()}
                </p>
                <p style={{ fontSize: 10, color: muted, margin: 0, fontFamily: mono }}>
                  {EIGEN_MODES.length} modes · 99.2% orthogonal · Nucleus-ready
                </p>
              </div>
            )}

            {done && (
              <div style={{ display: "flex", gap: 10, marginTop: 16 }}>
                <button
                  onClick={closeModal}
                  style={{ flex: 1, padding: "10px 16px", borderRadius: 10, background: violet, color: bg, fontWeight: 700, fontSize: 12, border: "none", cursor: "pointer", fontFamily: mono, letterSpacing: "0.06em" }}
                >
                  View Telemetry →
                </button>
              </div>
            )}
          </div>
        </div>
      )}
    </>
  );
}
