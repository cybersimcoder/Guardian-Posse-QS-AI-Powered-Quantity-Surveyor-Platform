/**
 * LaserPhotonics — FAM-PH: Free-Space Optical Governance hub.
 *
 * Seven innovations (GP-#509–#515) applying Guardian Posse PCM + RTOS
 * governance architecture to free-space laser / inter-satellite link (ISL)
 * communication. Zero AtomBeam IP — all codec and governance work is
 * independently developed Guardian Posse architecture.
 */
import { useState, useCallback, useEffect, useRef } from "react";
import SiteMeta from "@/components/SiteMeta";
import PhotonicSeal from "@/components/PhotonicSeal";
import { Zap, GitBranch, Radio, Cpu, Lock, Activity, X, Layers, Network, Shield } from "lucide-react";

/* ── palette ──────────────────────────────────────────────────────────── */
const bg       = "#060a0c";
const card     = "#0c1014";
const border   = "rgba(255,255,255,0.07)";
const borderHi = "rgba(255,255,255,0.13)";
const CYAN     = "#22d3ee";
const cyanDim  = "rgba(34,211,238,0.10)";
const cyanBdr  = "rgba(34,211,238,0.22)";
const violet   = "#a78bfa";
const gold     = "#fbbf24";
const green    = "#34d399";
const orange   = "#fb923c";
const blue     = "#60a5fa";
const red      = "#f87171";
const fg       = "#eef2f6";
const muted    = "rgba(238,242,246,0.55)";
const mono     = "'JetBrains Mono', monospace";

/* ── WDM wavelength colours (ITU-T C-band) ───────────────────────────── */
const WDM_CHANNELS = [
  { λ: "1550 nm", color: CYAN,   amp: 1.00 },
  { λ: "1548 nm", color: blue,   amp: 0.88 },
  { λ: "1546 nm", color: violet, amp: 0.74 },
  { λ: "1544 nm", color: green,  amp: 0.61 },
];

/* ── constellation nodes for geodesic visual ────────────────────────── */
const CONST_NODES = [
  { id: "A", x: 0.05, y: 0.50, label: "Node A" },
  { id: "B", x: 0.28, y: 0.22, label: "Node B" },
  { id: "C", x: 0.52, y: 0.14, label: "Node C" },
  { id: "D", x: 0.52, y: 0.82, label: "Node D" },
  { id: "E", x: 0.76, y: 0.28, label: "Node E" },
  { id: "F", x: 0.95, y: 0.50, label: "Node F" },
];
const GEODESIC_PATH  = ["A","B","C","E","F"];
const ATTACK_DETOUR  = ["B","D","E"];

/* ── innovation definitions ───────────────────────────────────────────── */
interface Innovation {
  tag: string;
  gp: string;
  pcm: string;
  color: string;
  Icon: React.ElementType;
  title: string;
  oneLiner: string;
  body: string;
  steps: string[];
  receiptPrefix: string;
  VisualFn: (progress: number, extra?: boolean) => React.ReactNode;
}

const INNOVATIONS: Innovation[] = [
  {
    tag: "PHE-CR", gp: "GP-#509", pcm: "PCM-CCCXCVI", color: CYAN,
    Icon: Layers,
    title: "Photonic Eigenspace Governance",
    oneLiner: "WDM wavelength assignment IS the eigendecomposition receipt.",
    body: "Each WDM wavelength channel is an orthogonal eigenmode of the photonic channel operator. The characteristic polynomial of the WDM multiplexer is the PCM receipt — a single compact proof binding all wavelength assignments simultaneously.",
    steps: [
      "Initialising WDM channel operator…",
      "Assigning ITU-T C-band wavelengths…",
      "Decomposing into orthogonal eigenmodes…",
      "Computing WDM characteristic polynomial…",
      "Binding PHE-CR receipt to Nucleus…",
    ],
    receiptPrefix: "PHE",
    VisualFn: (progress) => (
      <div style={{ display: "flex", alignItems: "flex-end", gap: 10, height: 64, padding: "0 4px" }}>
        {WDM_CHANNELS.map((ch, i) => (
          <div key={ch.λ} style={{ flex: 1, display: "flex", flexDirection: "column", alignItems: "center", gap: 4 }}>
            <div style={{
              width: "100%",
              height: progress > (i * 0.2) ? `${ch.amp * 52}px` : "0px",
              background: `linear-gradient(180deg,${ch.color}cc 0%,${ch.color}33 100%)`,
              borderRadius: "3px 3px 0 0",
              border: `1px solid ${ch.color}44`,
              transition: `height 0.5s cubic-bezier(0.34,1.56,0.64,1) ${i * 0.1}s`,
            }} />
            <span style={{ fontSize: 8, fontFamily: mono, color: ch.color }}>{ch.λ}</span>
          </div>
        ))}
      </div>
    ),
  },
  {
    tag: "CGR-CR", gp: "GP-#510", pcm: "PCM-CCCXCVII", color: blue,
    Icon: Network,
    title: "Constellation Geodesic Receipt",
    oneLiner: "Off-path routing changes the orbital geodesic — detectable without decryption.",
    body: "The governance receipt binds to the shortest geodesic path on the orbital sphere. A relay attack routes data through an unauthorized satellite, changing the constellation geodesic distance. The deviation is detectable from orbital mechanics alone — no decryption required.",
    steps: [
      "Loading constellation topology…",
      "Computing baseline orbital geodesic…",
      "Measuring path length L₀…",
      "Scanning for routing anomalies…",
      "Sealing CGR-CR receipt…",
    ],
    receiptPrefix: "CGR",
    VisualFn: (progress, showAttack) => {
      const showPath = progress > 0.3;
      return (
        <svg viewBox="0 0 400 100" style={{ width: "100%", height: 72 }}>
          {/* edges */}
          {[["A","B"],["B","C"],["C","E"],["E","F"],["A","D"],["D","E"],["B","D"]].map(([f,t]) => {
            const fn = CONST_NODES.find(n=>n.id===f)!;
            const tn = CONST_NODES.find(n=>n.id===t)!;
            return <line key={f+t} x1={fn.x*400} y1={fn.y*100} x2={tn.x*400} y2={tn.y*100} stroke="rgba(255,255,255,0.08)" strokeWidth={0.8} />;
          })}
          {/* geodesic */}
          {showPath && GEODESIC_PATH.map((id,i) => {
            if (i === 0) return null;
            const fn = CONST_NODES.find(n=>n.id===GEODESIC_PATH[i-1])!;
            const tn = CONST_NODES.find(n=>n.id===id)!;
            return <line key={"geo"+i} x1={fn.x*400} y1={fn.y*100} x2={tn.x*400} y2={tn.y*100} stroke={CYAN} strokeWidth={2} opacity={0.8} style={{transition:"opacity 0.4s"}} />;
          })}
          {/* attack detour */}
          {showAttack && showPath && ATTACK_DETOUR.map((id,i) => {
            if (i === 0) return null;
            const fn = CONST_NODES.find(n=>n.id===ATTACK_DETOUR[i-1])!;
            const tn = CONST_NODES.find(n=>n.id===id)!;
            return <line key={"atk"+i} x1={fn.x*400} y1={fn.y*100} x2={tn.x*400} y2={tn.y*100} stroke={red} strokeWidth={2} strokeDasharray="4 2" opacity={0.8} />;
          })}
          {/* nodes */}
          {CONST_NODES.map(n => (
            <g key={n.id}>
              <circle cx={n.x*400} cy={n.y*100} r={5} fill={showPath ? (GEODESIC_PATH.includes(n.id) ? CYAN : "rgba(255,255,255,0.12)") : "rgba(255,255,255,0.12)"} style={{transition:"fill 0.3s"}} />
              <text x={n.x*400} y={n.y*100-8} textAnchor="middle" fontSize={7} fill={muted} fontFamily={mono}>{n.label}</text>
            </g>
          ))}
        </svg>
      );
    },
  },
  {
    tag: "PCT-CR", gp: "GP-#511", pcm: "PCM-CCCXCVIII", color: violet,
    Icon: Activity,
    title: "Photonic CRTA Chain",
    oneLiner: "Photon arrival timing jitter is the physical link fingerprint — unforgeable.",
    body: "Each laser hop's PCM receipt binds the photon timing statistics — mean arrival interval and jitter distribution — of that specific physical link. A replay attacker cannot reproduce the exact photon timing of the original link. The physical channel IS the authentication credential.",
    steps: [
      "Sampling photon arrival timestamps…",
      "Computing inter-arrival jitter histogram…",
      "Extracting timing fingerprint…",
      "Rolling CRTA hash over jitter profile…",
      "Sealing PCT-CR receipt…",
    ],
    receiptPrefix: "PCT",
    VisualFn: (progress) => {
      const bars = [0.3, 0.7, 1.0, 0.85, 0.6, 0.4, 0.2, 0.15, 0.1];
      return (
        <div style={{ display: "flex", flexDirection: "column", gap: 4 }}>
          <p style={{ fontSize: 9, fontFamily: mono, color: muted, margin: 0, textTransform: "uppercase", letterSpacing: "0.12em" }}>Inter-arrival jitter histogram</p>
          <div style={{ display: "flex", alignItems: "flex-end", gap: 4, height: 48 }}>
            {bars.map((h, i) => (
              <div key={i} style={{ flex: 1, height: progress > i * 0.1 ? `${h * 44}px` : "0px", background: `${violet}88`, borderRadius: "2px 2px 0 0", border: `1px solid ${violet}44`, transition: `height 0.4s ease ${i * 0.06}s` }} />
            ))}
          </div>
        </div>
      );
    },
  },
  {
    tag: "PHS-CR", gp: "GP-#512", pcm: "PCM-CCCXCIX", color: gold,
    Icon: Cpu,
    title: "RTOS-Governed PAT Scheduler",
    oneLiner: "Every laser acquisition handshake gets a formally-scheduled, auditable RTOS receipt.",
    body: "Pointing, acquisition, and tracking (PAT) must complete within microsecond timing budgets. Our RTOS portability gate brings deterministic scheduling to the optical modem — every PAT handshake produces a PCM receipt recording timestamp, pointing vector, lock duration, and SNR. For defence applications: a tamper-evident log of exactly which nodes communicated, when, and for how long.",
    steps: [
      "Initiating RTOS PAT task scheduler…",
      "Acquire: beam steering to target bearing…",
      "Track: closed-loop pointing correction…",
      "Lock: coherence confirmed at SNR 35.2 dB…",
      "Sealing PHS-CR receipt…",
    ],
    receiptPrefix: "PHS",
    VisualFn: (progress) => {
      const tasks = [
        { label: "Acquire", width: 0.28, color: gold },
        { label: "Track",   width: 0.32, color: orange },
        { label: "Lock",    width: 0.24, color: green },
        { label: "Handoff", width: 0.16, color: CYAN },
      ];
      let offset = 0;
      return (
        <div style={{ display: "flex", flexDirection: "column", gap: 5 }}>
          <p style={{ fontSize: 9, fontFamily: mono, color: muted, margin: 0, textTransform: "uppercase", letterSpacing: "0.12em" }}>PAT task timeline</p>
          <div style={{ position: "relative", height: 28, background: "rgba(255,255,255,0.03)", borderRadius: 6, overflow: "hidden" }}>
            {tasks.map((t, i) => {
              const left = offset;
              offset += t.width;
              return (
                <div key={t.label} style={{
                  position: "absolute",
                  left: `${left * 100}%`,
                  width: progress > i * 0.22 ? `${t.width * 100}%` : "0%",
                  height: "100%",
                  background: `${t.color}44`,
                  borderRight: `1px solid ${t.color}66`,
                  display: "flex", alignItems: "center", justifyContent: "center",
                  overflow: "hidden",
                  transition: `width 0.4s ease ${i * 0.15}s`,
                }}>
                  <span style={{ fontSize: 8, fontFamily: mono, color: t.color, whiteSpace: "nowrap" }}>{t.label}</span>
                </div>
              );
            })}
          </div>
        </div>
      );
    },
  },
  {
    tag: "CCS-CR", gp: "GP-#513", pcm: "PCM-CCCC", color: green,
    Icon: GitBranch,
    title: "Causal Constellation Chain",
    oneLiner: "Orbital mechanics enforce the causal DAG — provenance is physically impossible to forge.",
    body: "If satellite A was never in laser range of C at time T, data cannot have gone A→C without transiting B. The constellation topology creates a physically-enforced causal DAG. The topological sort of a packet's route IS an orbital-mechanics proof of data provenance — verifiable from public orbital data.",
    steps: [
      "Loading orbital ephemeris data…",
      "Computing laser-range visibility windows…",
      "Constructing causal DAG from orbital mechanics…",
      "Running topological sort on route…",
      "Sealing CCS-CR receipt…",
    ],
    receiptPrefix: "CCS",
    VisualFn: (progress) => {
      const orbitNodes = ["Sat-1","Sat-2","Sat-3","Sat-4","Sat-5"];
      const visMatrix = [[1,1,0,0],[1,1,1,0],[0,1,1,1],[0,0,1,1]]; // time windows
      return (
        <div style={{ display: "flex", flexDirection: "column", gap: 4 }}>
          <p style={{ fontSize: 9, fontFamily: mono, color: muted, margin: 0, textTransform: "uppercase", letterSpacing: "0.12em" }}>Laser range visibility window</p>
          <div style={{ display: "grid", gridTemplateColumns: "40px repeat(4,1fr)", gap: 2 }}>
            {orbitNodes.slice(0,4).map((sat, row) => (
              <>
                <span key={sat} style={{ fontSize: 8, fontFamily: mono, color: muted, alignSelf: "center" }}>{sat}</span>
                {[0,1,2,3].map(col => {
                  const lit = visMatrix[row][col] && progress > (row + col) * 0.06;
                  return <div key={col} style={{ height: 14, borderRadius: 3, background: lit ? `${green}55` : "rgba(255,255,255,0.04)", border: `1px solid ${lit ? green+"44" : "rgba(255,255,255,0.06)"}`, transition: `background 0.3s ease ${(row+col)*0.04}s` }} />;
                })}
              </>
            ))}
          </div>
        </div>
      );
    },
  },
  {
    tag: "QKB-CR", gp: "GP-#514", pcm: "PCM-CCCCI", color: violet,
    Icon: Lock,
    title: "QKD-Bound PCM Receipt",
    oneLiner: "Information-theoretically secure receipt — bound to quantum randomness, not classical keys.",
    body: "Free-space laser links can carry quantum key distribution using individual photon polarization states. This invention binds the PCM receipt to the raw quantum random number extracted from the QKD exchange — not the derived classical key. No classical or quantum computer can forge it without access to the original photon states.",
    steps: [
      "Initialising QKD photon source…",
      "Transmitting polarised photon stream…",
      "Sifting basis-matched measurements…",
      "Extracting quantum random bits…",
      "Binding QKB-CR receipt to PCM chain…",
    ],
    receiptPrefix: "QKB",
    VisualFn: (progress) => {
      const states = ["↑","↓","→","←","↑","→","↓","↑","←","→","↑","↓"];
      const bases  = ["+","+","×","×","+","×","+","+","×","×","+","+"];
      const matched= [1,1,0,0,1,0,1,1,0,0,1,1];
      return (
        <div style={{ display: "flex", flexDirection: "column", gap: 4 }}>
          <p style={{ fontSize: 9, fontFamily: mono, color: muted, margin: 0, textTransform: "uppercase", letterSpacing: "0.12em" }}>Photon polarisation stream</p>
          <div style={{ display: "flex", gap: 3, flexWrap: "wrap" }}>
            {states.map((s, i) => {
              const vis = progress > i * 0.07;
              return (
                <div key={i} style={{ width: 22, height: 28, borderRadius: 4, background: vis ? (matched[i] ? `${violet}44` : "rgba(255,255,255,0.04)") : "transparent", border: `1px solid ${vis ? (matched[i] ? violet+"66" : "rgba(255,255,255,0.08)") : "transparent"}`, display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center", gap: 1, transition: `all 0.3s ease ${i*0.04}s` }}>
                  <span style={{ fontSize: 10, color: matched[i] ? violet : muted }}>{vis ? s : ""}</span>
                  <span style={{ fontSize: 7, fontFamily: mono, color: matched[i] ? violet : "transparent" }}>{bases[i]}</span>
                </div>
              );
            })}
          </div>
        </div>
      );
    },
  },
  {
    tag: "OCA-CR", gp: "GP-#515", pcm: "PCM-CCCCII", color: orange,
    Icon: Radio,
    title: "Optical Channel Attestation",
    oneLiner: "Link quality metrics — SNR, BER, scintillation — are the governance receipt.",
    body: "Instead of a separate telemetry system, this invention binds channel quality metrics (SNR, BER, scintillation index) directly into the PCM receipt. Codec compression ratio at each timestep IS the channel quality attestation. When the link degrades, the receipt automatically flags the anomaly — compressed data and channel health report in one object.",
    steps: [
      "Measuring link signal-to-noise ratio…",
      "Sampling bit-error rate…",
      "Computing scintillation index…",
      "Folding metrics into PCM receipt…",
      "Sealing OCA-CR attestation…",
    ],
    receiptPrefix: "OCA",
    VisualFn: (progress) => {
      const metrics = [
        { label: "SNR",          value: 35.2, max: 40, color: green,  unit: "dB" },
        { label: "BER",          value: 12,   max: 100, color: orange, unit: "×10⁻¹⁰" },
        { label: "Scintillation",value: 3.1,  max: 10,  color: CYAN,   unit: "σ²" },
      ];
      return (
        <div style={{ display: "flex", flexDirection: "column", gap: 6 }}>
          {metrics.map((m, i) => (
            <div key={m.label} style={{ display: "flex", alignItems: "center", gap: 8 }}>
              <span style={{ fontSize: 9, fontFamily: mono, color: muted, width: 72, flexShrink: 0 }}>{m.label}</span>
              <div style={{ flex: 1, height: 8, background: "rgba(255,255,255,0.05)", borderRadius: 4, overflow: "hidden" }}>
                <div style={{ height: "100%", width: progress > i * 0.25 ? `${(m.value / m.max) * 100}%` : "0%", background: m.color, borderRadius: 4, transition: `width 0.5s ease ${i * 0.1}s` }} />
              </div>
              <span style={{ fontSize: 9, fontFamily: mono, color: m.color, width: 52, flexShrink: 0, textAlign: "right" }}>{progress > i * 0.25 ? `${m.value} ${m.unit}` : ""}</span>
            </div>
          ))}
        </div>
      );
    },
  },
];

/* ── helpers ─────────────────────────────────────────────────────────── */
async function deriveReceipt(prefix: string): Promise<string> {
  const buf = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(`PH|${prefix}|${Date.now()}`));
  return Array.from(new Uint8Array(buf)).map(b => b.toString(16).padStart(2, "0")).join("").slice(0, 18);
}

/* ── component ───────────────────────────────────────────────────────── */
export default function LaserPhotonics() {
  const [active,    setActive]    = useState<number | null>(null);
  const [stepIdx,   setStepIdx]   = useState(0);
  const [progress,  setProgress]  = useState(0);
  const [receipt,   setReceipt]   = useState("");
  const [done,      setDone]      = useState(false);
  const [sessionFP, setSessionFP] = useState("");
  const timerRef = useRef<ReturnType<typeof setInterval> | null>(null);

  const openModal = useCallback(async (idx: number) => {
    setActive(idx);
    setStepIdx(0);
    setProgress(0);
    setReceipt("");
    setDone(false);

    const inv = INNOVATIONS[idx];
    for (let i = 0; i < inv.steps.length; i++) {
      await new Promise(r => setTimeout(r, 800));
      setStepIdx(i + 1);
      setProgress((i + 1) / inv.steps.length);
    }

    const fp = await deriveReceipt(inv.receiptPrefix);
    setReceipt(fp);
    setSessionFP(fp);
    setDone(true);
  }, []);

  const closeModal = useCallback(() => {
    if (timerRef.current) clearInterval(timerRef.current);
    setActive(null);
  }, []);

  useEffect(() => {
    document.body.style.overflow = active !== null ? "hidden" : "";
    return () => { document.body.style.overflow = ""; };
  }, [active]);

  const inv = active !== null ? INNOVATIONS[active] : null;

  return (
    <>
      <SiteMeta
        title="Laser & Photonics Governance — FAM-PH GP-#509–#515 · Kojie Tools"
        description="Seven innovations applying Guardian Posse PCM + RTOS governance to free-space optical and inter-satellite laser links. Zero external IP — pure Guardian Posse architecture."
      />

      <div style={{ background: bg, minHeight: "100vh", color: fg, fontFamily: "'Inter', sans-serif" }}>
        <div style={{ maxWidth: 1140, margin: "0 auto", padding: "48px 24px" }}>

          {/* ── Hero ──────────────────────────────────────────────── */}
          <div style={{ textAlign: "center", marginBottom: 56 }}>
            <div style={{ display: "inline-flex", alignItems: "center", gap: 8, padding: "5px 16px", borderRadius: 99, background: cyanDim, border: `1px solid ${cyanBdr}`, marginBottom: 20 }}>
              <span style={{ width: 6, height: 6, borderRadius: "50%", background: CYAN, display: "inline-block" }} />
              <span style={{ fontSize: 10, fontFamily: mono, color: CYAN, textTransform: "uppercase", letterSpacing: "0.18em", fontWeight: 700 }}>
                FAM-PH · GP-#509–#515 · 7 Inventions · Preparing
              </span>
            </div>

            <h1 style={{ fontFamily: "'Cormorant Garamond', serif", fontSize: "clamp(2.4rem, 5vw, 3.6rem)", fontWeight: 700, margin: "0 0 16px", lineHeight: 1.12 }}>
              Free-Space Optical
              <br />
              <span style={{ color: CYAN }}>Governance</span>
            </h1>

            <p style={{ fontSize: "clamp(0.95rem, 2vw, 1.12rem)", color: muted, maxWidth: 680, margin: "0 auto 14px", lineHeight: 1.72 }}>
              Starlink built the highway. This is the chain-of-custody system for everything
              that moves on it — seven innovations applying Guardian Posse PCM + RTOS architecture
              to laser inter-satellite links. Zero AtomBeam IP.
            </p>
            <p style={{ fontSize: 12, color: "rgba(238,242,246,0.3)", fontFamily: mono, margin: 0 }}>
              Select an innovation below to experience it.
            </p>
          </div>

          {/* ── Innovation grid ──────────────────────────────────── */}
          <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(min(100%,310px),1fr))", gap: 14, marginBottom: 48 }}>
            {INNOVATIONS.map((inv, i) => (
              <div key={inv.tag} style={{ background: card, border: `1px solid ${border}`, borderRadius: 16, padding: "20px 20px 16px", display: "flex", flexDirection: "column", gap: 0, transition: "border-color 0.2s" }}
                onMouseEnter={e => (e.currentTarget.style.borderColor = `${inv.color}40`)}
                onMouseLeave={e => (e.currentTarget.style.borderColor = border)}
              >
                {/* header */}
                <div style={{ display: "flex", alignItems: "center", gap: 8, marginBottom: 12 }}>
                  <div style={{ width: 32, height: 32, borderRadius: 9, background: `${inv.color}14`, border: `1px solid ${inv.color}30`, display: "flex", alignItems: "center", justifyContent: "center", flexShrink: 0 }}>
                    <inv.Icon style={{ width: 15, height: 15, color: inv.color }} />
                  </div>
                  <div style={{ flex: 1, minWidth: 0 }}>
                    <span style={{ fontSize: 9, fontFamily: mono, color: inv.color, fontWeight: 700, textTransform: "uppercase", letterSpacing: "0.14em", background: `${inv.color}14`, border: `1px solid ${inv.color}30`, padding: "2px 6px", borderRadius: 4 }}>{inv.tag}</span>
                  </div>
                  <span style={{ fontSize: 9, fontFamily: mono, color: muted }}>{inv.gp}</span>
                </div>

                <h3 style={{ fontSize: 13, fontWeight: 700, color: fg, margin: "0 0 6px", lineHeight: 1.35 }}>{inv.title}</h3>
                <p style={{ fontSize: 12, color: muted, margin: "0 0 14px", lineHeight: 1.6, flex: 1 }}>{inv.oneLiner}</p>

                <button
                  onClick={() => openModal(i)}
                  style={{ width: "100%", padding: "8px 14px", borderRadius: 9, background: `${inv.color}18`, border: `1px solid ${inv.color}40`, color: inv.color, fontSize: 11, fontFamily: mono, fontWeight: 700, cursor: "pointer", letterSpacing: "0.08em", display: "flex", alignItems: "center", justifyContent: "center", gap: 6, transition: "background 0.2s" }}
                  onMouseEnter={e => (e.currentTarget.style.background = `${inv.color}28`)}
                  onMouseLeave={e => (e.currentTarget.style.background = `${inv.color}18`)}
                >
                  <Zap style={{ width: 11, height: 11 }} />
                  Experience {inv.tag}
                </button>
              </div>
            ))}
          </div>

          {/* ── What Starlink didn't build ────────────────────────── */}
          <div style={{ background: card, border: `1px solid ${borderHi}`, borderRadius: 16, padding: "28px 28px", marginBottom: 48 }}>
            <h2 style={{ fontFamily: "'Cormorant Garamond', serif", fontSize: 22, fontWeight: 700, color: fg, margin: "0 0 18px" }}>
              What Starlink Didn't Build
            </h2>
            <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 0 }}>
              {[
                { label: "Starlink ISL", items: ["Fast, low-latency inter-satellite links", "WDM multiplexing on laser channels", "Custom ASIC firmware, closed source", "No governance — data flows, no receipts", "No tamper-evidence on routing path", "Classical crypto (assumed)"], dim: true },
                { label: "FAM-PH adds", items: ["WDM eigenspace = PCM receipt (PHE-CR)", "Constellation geodesic tamper evidence (CGR-CR)", "RTOS-scheduled PAT handshake audit (PHS-CR)", "Photon timing fingerprint per hop (PCT-CR)", "Orbital-mechanics causal proof (CCS-CR)", "QKD-bound information-theoretic receipt (QKB-CR)"], dim: false },
              ].map(col => (
                <div key={col.label} style={{ padding: "0 16px", borderRight: col.dim ? `1px solid ${border}` : "none" }}>
                  <p style={{ fontSize: 10, fontFamily: mono, color: col.dim ? muted : CYAN, textTransform: "uppercase", letterSpacing: "0.14em", margin: "0 0 12px", fontWeight: 700 }}>{col.label}</p>
                  <ul style={{ listStyle: "none", margin: 0, padding: 0, display: "flex", flexDirection: "column", gap: 9 }}>
                    {col.items.map(item => (
                      <li key={item} style={{ display: "flex", alignItems: "flex-start", gap: 8 }}>
                        <span style={{ color: col.dim ? "rgba(255,255,255,0.18)" : CYAN, fontSize: 11, marginTop: 1, flexShrink: 0 }}>{col.dim ? "–" : "✦"}</span>
                        <span style={{ fontSize: 13, color: col.dim ? "rgba(238,242,246,0.30)" : muted, lineHeight: 1.5 }}>{item}</span>
                      </li>
                    ))}
                  </ul>
                </div>
              ))}
            </div>
          </div>

          {/* ── Photonic Seal telemetry ───────────────────────────── */}
          <div style={{ marginBottom: 48 }}>
            <p style={{ fontSize: 11, fontFamily: mono, color: "rgba(255,255,255,0.28)", textTransform: "uppercase", letterSpacing: "0.18em", margin: "0 0 12px" }}>
              Photonic Telemetry &amp; Security Seal · FAM-PH
            </p>
            <PhotonicSeal receiptTag="PHE-CR" context="kojie.works · free-space optical governance v1.0" sessionFP={sessionFP} />
          </div>

          {/* ── Patent family table ───────────────────────────────── */}
          <div>
            <p style={{ fontSize: 11, fontFamily: mono, color: "rgba(255,255,255,0.28)", textTransform: "uppercase", letterSpacing: "0.18em", margin: "0 0 16px" }}>
              FAM-PH Patent Family · Preparing for Filing
            </p>
            <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(min(100%,230px),1fr))", gap: 10 }}>
              {INNOVATIONS.map(p => (
                <div key={p.tag} style={{ background: card, border: `1px solid ${border}`, borderRadius: 12, padding: "14px 16px" }}>
                  <div style={{ display: "flex", alignItems: "center", gap: 6, marginBottom: 8 }}>
                    <span style={{ fontSize: 9, fontFamily: mono, color: p.color, background: `${p.color}14`, border: `1px solid ${p.color}30`, padding: "2px 6px", borderRadius: 4 }}>{p.tag}</span>
                    <span style={{ fontSize: 9, fontFamily: mono, color: muted, marginLeft: "auto" }}>{p.gp}</span>
                  </div>
                  <p style={{ fontSize: 12, fontWeight: 700, color: fg, margin: "0 0 4px", lineHeight: 1.35 }}>{p.title}</p>
                  <p style={{ fontSize: 9, fontFamily: mono, color: "rgba(255,255,255,0.2)", margin: 0 }}>{p.pcm}</p>
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>

      {/* ── Experience Modal ──────────────────────────────────────── */}
      {active !== null && inv && (
        <div
          onClick={e => { if (e.target === e.currentTarget) closeModal(); }}
          style={{ position: "fixed", inset: 0, background: "rgba(0,0,0,0.80)", backdropFilter: "blur(10px)", zIndex: 1000, display: "flex", alignItems: "center", justifyContent: "center", padding: 24 }}
        >
          <div style={{ background: "#0a0e12", border: `1px solid ${inv.color}40`, borderRadius: 20, padding: "30px 30px 26px", width: "100%", maxWidth: 520, position: "relative" }}>
            <button onClick={closeModal} style={{ position: "absolute", top: 14, right: 14, background: "transparent", border: "none", color: muted, cursor: "pointer", padding: 6, borderRadius: 8 }}>
              <X style={{ width: 15, height: 15 }} />
            </button>

            {/* modal header */}
            <div style={{ marginBottom: 20 }}>
              <div style={{ display: "flex", alignItems: "center", gap: 8, marginBottom: 8 }}>
                <span style={{ fontSize: 9, fontFamily: mono, color: inv.color, fontWeight: 700, textTransform: "uppercase", letterSpacing: "0.16em", background: `${inv.color}14`, border: `1px solid ${inv.color}30`, padding: "2px 8px", borderRadius: 4 }}>{inv.tag}</span>
                <span style={{ fontSize: 9, fontFamily: mono, color: muted }}>{inv.gp} · {inv.pcm}</span>
              </div>
              <h2 style={{ fontFamily: "'Cormorant Garamond', serif", fontSize: 20, fontWeight: 700, color: fg, margin: "0 0 6px" }}>{inv.title}</h2>
              <p style={{ fontSize: 12, color: muted, margin: 0, lineHeight: 1.6 }}>{inv.body}</p>
            </div>

            {/* steps */}
            <div style={{ display: "flex", flexDirection: "column", gap: 6, marginBottom: 18 }}>
              {inv.steps.map((step, i) => {
                const reached = stepIdx > i;
                const active_ = stepIdx === i;
                return (
                  <div key={i} style={{ display: "flex", alignItems: "center", gap: 9, opacity: reached || active_ ? 1 : 0.22, transition: "opacity 0.4s" }}>
                    <span style={{ width: 16, height: 16, borderRadius: "50%", background: reached ? `${inv.color}20` : "rgba(255,255,255,0.04)", border: `1px solid ${reached ? inv.color : "rgba(255,255,255,0.08)"}`, display: "flex", alignItems: "center", justifyContent: "center", flexShrink: 0, fontSize: 8, color: reached ? inv.color : muted }}>
                      {reached ? "✓" : active_ ? "·" : i + 1}
                    </span>
                    <span style={{ fontSize: 11, fontFamily: mono, color: reached ? fg : muted }}>{step}</span>
                    {active_ && <span style={{ width: 5, height: 5, borderRadius: "50%", background: inv.color, marginLeft: "auto" }} />}
                  </div>
                );
              })}
            </div>

            {/* visual */}
            <div style={{ background: "rgba(255,255,255,0.02)", borderRadius: 10, padding: "14px", border: "1px solid rgba(255,255,255,0.05)", marginBottom: 16 }}>
              {inv.VisualFn(progress)}
            </div>

            {/* receipt */}
            {done && receipt && (
              <div style={{ background: `${inv.color}09`, border: `1px solid ${inv.color}33`, borderRadius: 10, padding: "12px 14px", marginBottom: 12 }}>
                <p style={{ fontSize: 9, fontFamily: mono, color: muted, textTransform: "uppercase", letterSpacing: "0.14em", margin: "0 0 5px" }}>
                  {inv.tag} Receipt
                </p>
                <p style={{ fontSize: 13, fontFamily: mono, color: inv.color, fontWeight: 700, margin: "0 0 3px", letterSpacing: "0.05em" }}>
                  {inv.receiptPrefix}-{receipt.slice(0, 16).toUpperCase()}
                </p>
                <p style={{ fontSize: 10, color: muted, margin: 0, fontFamily: mono }}>
                  FAM-PH · {inv.gp} · Nucleus-ready
                </p>
              </div>
            )}

            {done && (
              <button onClick={closeModal} style={{ width: "100%", padding: "10px 16px", borderRadius: 9, background: inv.color, color: "#060a0c", fontWeight: 700, fontSize: 12, border: "none", cursor: "pointer", fontFamily: mono, letterSpacing: "0.06em" }}>
                View Telemetry →
              </button>
            )}
          </div>
        </div>
      )}
    </>
  );
}
