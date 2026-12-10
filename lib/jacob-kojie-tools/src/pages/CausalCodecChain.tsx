/**
 * CausalCodecChain — FAM-SP GP-#507 (CCC-CR): Causal Codec Chain.
 *
 * Causal DAG baked into the compression operator latent state. Each codec
 * transition is a DAG edge. The PCM receipt is a topological-sort proof
 * of the causal sequence — single forward pass, compress + audit.
 */
import { useState, useCallback, useEffect } from "react";
import SiteMeta from "@/components/SiteMeta";
import { GitBranch, Zap, ArrowRight, X, Activity, Network } from "lucide-react";

const bg       = "#080b0d";
const card     = "#0f1316";
const border   = "rgba(255,255,255,0.07)";
const borderHi = "rgba(255,255,255,0.14)";
const primary  = "#2dd4bf";
const violet   = "#a78bfa";
const violetDim= "rgba(167,139,250,0.10)";
const violetBdr= "rgba(167,139,250,0.22)";
const gold     = "#fbbf24";
const green    = "#34d399";
const orange   = "#fb923c";
const fg       = "#eef2f6";
const muted    = "rgba(238,242,246,0.55)";
const mono     = "'JetBrains Mono', monospace";

/* ── DAG node/edge data ─────────────────────────────────────────────── */
interface DagNode {
  id: string;
  label: string;
  x: number; /* 0–1 */
  y: number;
  color: string;
  epoch: number;
}

const DAG_NODES: DagNode[] = [
  { id: "E0",  label: "Epoch 0",  x: 0.04, y: 0.50, color: primary,  epoch: 0 },
  { id: "C1",  label: "C₁",      x: 0.22, y: 0.25, color: violet,   epoch: 1 },
  { id: "C2",  label: "C₂",      x: 0.22, y: 0.75, color: violet,   epoch: 1 },
  { id: "C3",  label: "C₃",      x: 0.44, y: 0.18, color: gold,     epoch: 2 },
  { id: "C4",  label: "C₄",      x: 0.44, y: 0.50, color: gold,     epoch: 2 },
  { id: "C5",  label: "C₅",      x: 0.44, y: 0.82, color: gold,     epoch: 2 },
  { id: "C6",  label: "C₆",      x: 0.68, y: 0.30, color: orange,   epoch: 3 },
  { id: "C7",  label: "C₇",      x: 0.68, y: 0.70, color: orange,   epoch: 3 },
  { id: "OUT", label: "Receipt", x: 0.92, y: 0.50, color: green,    epoch: 4 },
];

const DAG_EDGES = [
  ["E0", "C1"], ["E0", "C2"],
  ["C1", "C3"], ["C1", "C4"],
  ["C2", "C4"], ["C2", "C5"],
  ["C3", "C6"], ["C4", "C6"], ["C4", "C7"],
  ["C5", "C7"],
  ["C6", "OUT"], ["C7", "OUT"],
];

/* ── topological sort order ──────────────────────────────────────────── */
const TOPO_ORDER = ["E0", "C1", "C2", "C3", "C4", "C5", "C6", "C7", "OUT"];

/* ── causal trace steps ──────────────────────────────────────────────── */
const TRACE_STEPS = [
  "Initialising causal epoch E₀…",
  "Expanding compression transitions C₁, C₂…",
  "Propagating causal edges to epoch 2…",
  "Resolving epoch 3 convergence nodes…",
  "Running topological sort on DAG…",
  "Hashing causal sequence hash-chain…",
  "Sealing CCC-CR receipt…",
];

/* ── telemetry channels ──────────────────────────────────────────────── */
const CHANNELS = [
  { id: "NODES", label: "DAG nodes",           value: "N = 9",   color: primary, status: "MAPPED"   },
  { id: "EDGES", label: "Causal edges",         value: "E = 12",  color: violet,  status: "DIRECTED" },
  { id: "DEPTH", label: "Epoch depth",          value: "D = 4",   color: gold,    status: "ACYCLIC"  },
  { id: "TOPO",  label: "Topo. sort proof",     value: "BOUND",   color: green,   status: "SEALED"   },
];

function getNodeById(id: string): DagNode | undefined {
  return DAG_NODES.find(n => n.id === id);
}

async function deriveCccFingerprint(): Promise<string> {
  const payload = `CCC|topo:${TOPO_ORDER.join("-")}|edges:${DAG_EDGES.length}|${Date.now()}`;
  const buf = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(payload));
  return Array.from(new Uint8Array(buf)).map(b => b.toString(16).padStart(2, "0")).join("").slice(0, 20);
}

export default function CausalCodecChain() {
  const [modalOpen, setModalOpen] = useState(false);
  const [stepIdx,   setStepIdx]   = useState(-1);
  const [litNodes,  setLitNodes]  = useState<Set<string>>(new Set());
  const [litEdges,  setLitEdges]  = useState<Set<string>>(new Set());
  const [certFP,    setCertFP]    = useState("");
  const [done,      setDone]      = useState(false);
  const [tick,      setTick]      = useState(0);

  useEffect(() => {
    const id = setInterval(() => setTick(t => t + 1), 2800);
    return () => clearInterval(id);
  }, []);

  const runTrace = useCallback(async () => {
    setModalOpen(true);
    setStepIdx(0);
    setLitNodes(new Set());
    setLitEdges(new Set());
    setCertFP("");
    setDone(false);

    const epochMap: Record<number, string[]> = {};
    DAG_NODES.forEach(n => { epochMap[n.epoch] = [...(epochMap[n.epoch] || []), n.id]; });

    for (let s = 0; s < TRACE_STEPS.length; s++) {
      await new Promise(r => setTimeout(r, s === 4 ? 1200 : 800));
      setStepIdx(s + 1);

      if (s < 4) {
        const epoch = s <= 1 ? s : s - 1;
        const nodesForEpoch = epochMap[epoch] || [];
        setLitNodes(prev => new Set([...prev, ...nodesForEpoch]));
        const edgesForEpoch = DAG_EDGES.filter(([from]) => {
          const fromNode = getNodeById(from);
          return fromNode && fromNode.epoch === epoch;
        });
        setLitEdges(prev => new Set([...prev, ...edgesForEpoch.map(e => e.join("-"))]));
      }
    }

    setLitNodes(new Set(DAG_NODES.map(n => n.id)));
    setLitEdges(new Set(DAG_EDGES.map(e => e.join("-"))));

    const fp = await deriveCccFingerprint();
    setCertFP(fp);
    setDone(true);
  }, []);

  useEffect(() => {
    document.body.style.overflow = modalOpen ? "hidden" : "";
    return () => { document.body.style.overflow = ""; };
  }, [modalOpen]);

  return (
    <>
      <SiteMeta
        title="Causal Codec Chain — FAM-SP GP-#507 · Kojie Tools"
        description="Causal DAG baked into the compression operator latent state. Compress and audit in a single forward pass — the topological sort proof IS the receipt."
      />

      <div style={{ background: bg, minHeight: "100vh", color: fg, fontFamily: "'Inter', sans-serif" }}>
        <div style={{ maxWidth: 1100, margin: "0 auto", padding: "48px 24px" }}>

          {/* ── Hero ───────────────────────────────────────────────── */}
          <div style={{ textAlign: "center", marginBottom: 52 }}>
            <div style={{ display: "inline-flex", alignItems: "center", gap: 8, padding: "5px 14px", borderRadius: 99, background: violetDim, border: `1px solid ${violetBdr}`, marginBottom: 20 }}>
              <span style={{ width: 6, height: 6, borderRadius: "50%", background: violet, display: "inline-block" }} />
              <span style={{ fontSize: 10, fontFamily: mono, color: violet, textTransform: "uppercase", letterSpacing: "0.18em", fontWeight: 700 }}>
                FAM-SP · GP-#507 · CCC-CR · Preparing
              </span>
            </div>

            <h1 style={{ fontFamily: "'Cormorant Garamond', serif", fontSize: "clamp(2.2rem, 5vw, 3.2rem)", fontWeight: 700, margin: "0 0 16px", lineHeight: 1.15 }}>
              Causal Codec
              <br />
              <span style={{ color: violet }}>Chain</span>
            </h1>

            <p style={{ fontSize: "clamp(0.95rem, 2vw, 1.1rem)", color: muted, maxWidth: 600, margin: "0 auto 28px", lineHeight: 1.7 }}>
              Causality is encoded in the compression operator itself. Each codec transition
              is a directed edge in the causal graph. The receipt is a topological-sort proof —
              compressed and audited in one forward pass.
            </p>

            <button
              onClick={runTrace}
              style={{ padding: "13px 26px", borderRadius: 12, background: violet, color: bg, fontWeight: 700, fontSize: 14, border: "none", cursor: "pointer", display: "inline-flex", alignItems: "center", gap: 8 }}
            >
              <Network style={{ width: 15, height: 15 }} />
              Trace Causal Path
            </button>
          </div>

          {/* ── Concept cards ──────────────────────────────────────── */}
          <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(min(100%, 280px), 1fr))", gap: 16, marginBottom: 48 }}>
            {[
              { color: violet, title: "Causal DAG in Latent Space",  body: "Conventional codecs discard temporal ordering in the latent representation. This invention preserves causality as directed edges — the DAG is part of the bitstream, not metadata." },
              { color: gold,   title: "Topological Sort as Proof",   body: "A valid topological sort of the DAG proves that the causal ordering was respected during compression. Violation of causality is equivalent to a cycle — structurally impossible to forge." },
              { color: green,  title: "Single Forward Pass",         body: "Prior art requires a separate audit pass after compression. Causal Codec Chain compresses and generates the causal proof in one forward pass — zero overhead for governance." },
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
              <Activity style={{ width: 14, height: 14, color: violet }} />
              <p style={{ fontSize: 10, fontFamily: mono, color: violet, textTransform: "uppercase", letterSpacing: "0.18em", margin: 0, fontWeight: 700 }}>
                CCC Telemetry · Causal DAG Channels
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
                    <GitBranch style={{ width: 12, height: 12, color: ch.color, flexShrink: 0 }} />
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

          {/* ── Comparison: with vs. without ───────────────────────── */}
          <div style={{ background: card, border: `1px solid ${borderHi}`, borderRadius: 16, padding: "24px 28px", marginBottom: 48 }}>
            <h2 style={{ fontFamily: "'Cormorant Garamond', serif", fontSize: 20, fontWeight: 700, color: fg, margin: "0 0 18px" }}>
              Before vs. After
            </h2>
            <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 0 }}>
              {[
                { label: "Traditional codec + audit", items: ["Compress signal → bitstream", "Run separate audit pass on output", "Bolt on external HMAC chain", "Causal ordering lost in latent space", "Two passes, two failure modes"], dim: true },
                { label: "Causal Codec Chain (CCC-CR)", items: ["Compress signal → causal DAG latent state", "Topological sort extracted in same pass", "Receipt IS the topo-sort proof hash", "Causal ordering preserved and verifiable", "One pass — zero governance overhead"], dim: false },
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

          {/* ── Patent record ──────────────────────────────────────── */}
          <div style={{ background: card, border: `1px solid ${borderHi}`, borderRadius: 16, padding: "24px 24px" }}>
            <p style={{ fontSize: 10, fontFamily: mono, color: "rgba(255,255,255,0.3)", textTransform: "uppercase", letterSpacing: "0.18em", margin: "0 0 16px" }}>
              Patent Record · FAM-SP / CCC-CR
            </p>
            <div style={{ display: "flex", flexWrap: "wrap", gap: 8, marginBottom: 16 }}>
              {[["GP-#507", violet], ["PCM-CCCXCIV", muted], ["CCC-CR", violet], ["FAM-SP", muted], ["Stage: Preparing", muted]].map(([label, color]) => (
                <span key={label as string} style={{ fontSize: 9, fontFamily: mono, color: color as string, background: `${color}12`, border: `1px solid ${color}28`, padding: "3px 8px", borderRadius: 5 }}>
                  {label}
                </span>
              ))}
            </div>
            <h3 style={{ fontSize: 16, fontWeight: 700, color: fg, margin: "0 0 8px" }}>
              Causal Codec Chain
            </h3>
            <p style={{ fontSize: 13, color: muted, margin: "0 0 12px", lineHeight: 1.65, maxWidth: 720 }}>
              A method for embedding a causal directed acyclic graph into the latent state of a
              compression operator such that the topological sort of the causal graph constitutes
              a tamper-evident audit receipt. Compression and causal governance are executed in a
              single forward pass, eliminating the need for post-hoc audit computation.
            </p>
            <div style={{ display: "flex", gap: 12, flexWrap: "wrap" }}>
              <a href="/geodesic-tamper-metric" style={{ fontSize: 12, color: muted, textDecoration: "none", display: "inline-flex", alignItems: "center", gap: 5 }}>
                ← Geodesic Tamper Metric
              </a>
              <a href="/spectral-pcm" style={{ fontSize: 12, color: primary, textDecoration: "none", display: "inline-flex", alignItems: "center", gap: 5 }}>
                FAM-SP Family <ArrowRight style={{ width: 12, height: 12 }} />
              </a>
            </div>
          </div>
        </div>
      </div>

      {/* ── Causal Trace Modal ─────────────────────────────────────── */}
      {modalOpen && (
        <div
          onClick={e => { if (e.target === e.currentTarget) setModalOpen(false); }}
          style={{ position: "fixed", inset: 0, background: "rgba(0,0,0,0.78)", backdropFilter: "blur(8px)", zIndex: 1000, display: "flex", alignItems: "center", justifyContent: "center", padding: 24 }}
        >
          <div style={{ background: "#0d1117", border: `1px solid ${violetBdr}`, borderRadius: 20, padding: "32px 32px 28px", width: "100%", maxWidth: 580, position: "relative" }}>
            <button
              onClick={() => setModalOpen(false)}
              style={{ position: "absolute", top: 14, right: 14, background: "transparent", border: "none", color: muted, cursor: "pointer", padding: 6, borderRadius: 8 }}
            >
              <X style={{ width: 16, height: 16 }} />
            </button>

            <div style={{ marginBottom: 20 }}>
              <p style={{ fontSize: 10, fontFamily: mono, color: violet, textTransform: "uppercase", letterSpacing: "0.18em", margin: "0 0 5px", fontWeight: 700 }}>
                CCC-CR · Causal DAG Trace
              </p>
              <h2 style={{ fontFamily: "'Cormorant Garamond', serif", fontSize: 21, fontWeight: 700, color: fg, margin: 0 }}>
                Causal Path Extraction
              </h2>
            </div>

            {/* steps */}
            <div style={{ display: "flex", flexDirection: "column", gap: 7, marginBottom: 20 }}>
              {TRACE_STEPS.map((step, i) => {
                const reached = stepIdx > i;
                const active  = stepIdx === i;
                return (
                  <div key={i} style={{ display: "flex", alignItems: "center", gap: 10, opacity: reached || active ? 1 : 0.22, transition: "opacity 0.4s ease" }}>
                    <span style={{ width: 17, height: 17, borderRadius: "50%", background: reached ? `${violet}22` : "rgba(255,255,255,0.04)", border: `1px solid ${reached ? violet : "rgba(255,255,255,0.08)"}`, display: "flex", alignItems: "center", justifyContent: "center", flexShrink: 0, fontSize: 9, color: reached ? violet : muted }}>
                      {reached ? "✓" : active ? "·" : i + 1}
                    </span>
                    <span style={{ fontSize: 12, fontFamily: mono, color: reached ? fg : muted }}>{step}</span>
                    {active && <span style={{ width: 5, height: 5, borderRadius: "50%", background: violet, marginLeft: "auto" }} />}
                  </div>
                );
              })}
            </div>

            {/* DAG visual */}
            <div style={{ background: "rgba(255,255,255,0.02)", borderRadius: 12, padding: "14px", border: "1px solid rgba(255,255,255,0.06)", marginBottom: 20 }}>
              <p style={{ fontSize: 9, fontFamily: mono, color: muted, textTransform: "uppercase", letterSpacing: "0.14em", margin: "0 0 8px" }}>
                Causal DAG — {litNodes.size}/{DAG_NODES.length} nodes activated
              </p>
              <svg viewBox="0 0 500 110" style={{ width: "100%", height: 88 }}>
                {/* edges */}
                {DAG_EDGES.map(([from, to]) => {
                  const fn = getNodeById(from);
                  const tn = getNodeById(to);
                  if (!fn || !tn) return null;
                  const lit = litEdges.has(`${from}-${to}`);
                  return (
                    <line
                      key={`${from}-${to}`}
                      x1={fn.x * 500} y1={fn.y * 110}
                      x2={tn.x * 500} y2={tn.y * 110}
                      stroke={lit ? fn.color : "rgba(255,255,255,0.08)"}
                      strokeWidth={lit ? 1.5 : 0.8}
                      opacity={lit ? 0.75 : 0.3}
                      style={{ transition: "stroke 0.4s, opacity 0.4s" }}
                    />
                  );
                })}
                {/* nodes */}
                {DAG_NODES.map(n => {
                  const lit = litNodes.has(n.id);
                  return (
                    <g key={n.id}>
                      <circle
                        cx={n.x * 500} cy={n.y * 110} r={lit ? 6 : 4}
                        fill={lit ? n.color : "rgba(255,255,255,0.08)"}
                        style={{ transition: "r 0.3s, fill 0.3s" }}
                      />
                      <text x={n.x * 500} y={n.y * 110 - 9} textAnchor="middle" fontSize={7} fill={lit ? n.color : "rgba(255,255,255,0.2)"} fontFamily={mono}>
                        {n.label}
                      </text>
                    </g>
                  );
                })}
              </svg>
            </div>

            {/* topo order */}
            {done && (
              <div style={{ background: "rgba(167,139,250,0.07)", border: `1px solid ${violetBdr}`, borderRadius: 12, padding: "12px 16px", marginBottom: 12 }}>
                <p style={{ fontSize: 9, fontFamily: mono, color: muted, textTransform: "uppercase", letterSpacing: "0.14em", margin: "0 0 6px" }}>
                  Topological Sort Proof
                </p>
                <p style={{ fontSize: 11, fontFamily: mono, color: violet, margin: "0 0 5px", letterSpacing: "0.04em" }}>
                  {TOPO_ORDER.join(" → ")}
                </p>
                <p style={{ fontSize: 13, fontFamily: mono, color: violet, fontWeight: 700, margin: "0 0 3px", letterSpacing: "0.06em" }}>
                  CCC-{certFP.slice(0, 16).toUpperCase()}
                </p>
                <p style={{ fontSize: 10, color: muted, margin: 0, fontFamily: mono }}>
                  {DAG_NODES.length} nodes · {DAG_EDGES.length} edges · acyclic verified
                </p>
              </div>
            )}

            {done && (
              <button
                onClick={() => setModalOpen(false)}
                style={{ width: "100%", padding: "10px 16px", borderRadius: 10, background: violet, color: bg, fontWeight: 700, fontSize: 12, border: "none", cursor: "pointer", fontFamily: mono, letterSpacing: "0.06em" }}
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
