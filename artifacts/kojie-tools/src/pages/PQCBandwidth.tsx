import { useMemo, useState } from "react";
import { Activity, Download, Printer, AlertTriangle, ShieldCheck } from "lucide-react";
import SiteMeta from "@/components/SiteMeta";
import {
  KEMS, SIGS, PROTOCOLS, SUITES,
  handshakeBytes, bandwidthImpact, lookupKem, lookupSig,
  type ProtocolId, type BandwidthInputs, type HandshakeBytes, type BandwidthOutputs,
} from "@/data/pqcBandwidth";

const bg = "#080b0d";
const card = "#0f1316";
const cardDeep = "#0a0d10";
const border = "rgba(255,255,255,0.07)";
const fg = "#eef2f6";
const muted = "rgba(255,255,255,0.78)";
const mutedHi = "rgba(255,255,255,0.88)";
const teal = "#00c8a0";
const gold = "#d4a843";
const violet = "#a78bfa";
const danger = "#ef4444";

interface SuiteState {
  kemId: string;
  leafSigId: string;
  caSigId: string;
}

function computeOrError(
  protocol: ProtocolId,
  suite: SuiteState,
  inputs: BandwidthInputs,
): { ok: true; hs: HandshakeBytes; bw: BandwidthOutputs } | { ok: false; error: string } {
  const proto = PROTOCOLS.find(p => p.id === protocol)!;
  const r = handshakeBytes(protocol, suite.kemId, suite.leafSigId, suite.caSigId);
  if ("error" in r) return { ok: false, error: r.error };
  const bw = bandwidthImpact(r, proto, inputs);
  return { ok: true, hs: r, bw };
}

function fmtBytes(n: number): string {
  if (n < 1024) return `${n.toFixed(0)} B`;
  if (n < 1024 * 1024) return `${(n / 1024).toFixed(1)} KiB`;
  return `${(n / 1024 / 1024).toFixed(2)} MiB`;
}
function fmtBps(n: number): string {
  if (n < 1000) return `${n.toFixed(0)} bps`;
  if (n < 1_000_000) return `${(n / 1000).toFixed(1)} kbps`;
  if (n < 1_000_000_000) return `${(n / 1_000_000).toFixed(2)} Mbps`;
  return `${(n / 1_000_000_000).toFixed(2)} Gbps`;
}

function downloadJson(filename: string, data: unknown) {
  const blob = new Blob([JSON.stringify(data, null, 2)], { type: "application/json" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url; a.download = filename; a.click();
  URL.revokeObjectURL(url);
}

export default function PQCBandwidth() {
  const [protocol, setProtocol] = useState<ProtocolId>("tls13");
  const [pre, setPre] = useState<SuiteState>({ kemId: "ecdh-p256", leafSigId: "rsa-2048", caSigId: "rsa-2048" });
  const [post, setPost] = useState<SuiteState>({ kemId: "x25519+ml-kem-768", leafSigId: "ml-dsa-65", caSigId: "ml-dsa-65" });
  const [inputs, setInputs] = useState<BandwidthInputs>({
    handshakesPerSec: 5,
    linkBps: 100_000_000, // 100 Mbps OT plant LAN
    mtuBytes: 1500,
    rttMs: 2,
  });

  const proto = PROTOCOLS.find(p => p.id === protocol)!;
  const preR = useMemo(() => computeOrError(protocol, pre, inputs), [protocol, pre, inputs]);
  const postR = useMemo(() => computeOrError(protocol, post, inputs), [protocol, post, inputs]);

  function applySuite(side: "pre" | "post", suiteId: string) {
    const s = SUITES.find(x => x.id === suiteId);
    if (!s) return;
    const next: SuiteState = { kemId: s.kemId, leafSigId: s.leafSigId, caSigId: s.caSigId };
    if (side === "pre") setPre(next); else setPost(next);
  }

  function exportJson() {
    if (!preR.ok || !postR.ok) return;
    downloadJson("pqc-bandwidth-impact.json", {
      generated: new Date().toISOString(),
      tool: "Kojie.works PQC Bandwidth & Latency Impact",
      protocol: proto,
      inputs,
      pre: { suite: pre, handshakeBytes: preR.hs, bandwidth: preR.bw },
      post: { suite: post, handshakeBytes: postR.hs, bandwidth: postR.bw },
      delta: {
        handshakeBytes: postR.hs.total - preR.hs.total,
        handshakeBytesPct: (postR.hs.total / preR.hs.total - 1) * 100,
        bandwidthDeltaBps: postR.bw.bitsPerSec - preR.bw.bitsPerSec,
        latencyDeltaMs: postR.bw.handshakeLatencyMs - preR.bw.handshakeLatencyMs,
        fragmentDelta: postR.bw.fragmentsPerHandshake - preR.bw.fragmentsPerHandshake,
      },
      sources: [
        "FIPS 203 (ML-KEM)", "FIPS 204 (ML-DSA)", "FIPS 205 (SLH-DSA)",
        "RFC 8446 (TLS 1.3)", "RFC 7296 (IKEv2)",
        "draft-ietf-tls-hybrid-design", "draft-ietf-ipsecme-ikev2-multiple-ke",
        "NSA CNSA 2.0", "CISA Quantum-Readiness", "NIST IR 8547 IPD",
      ],
    });
  }

  return (
    <>
      <SiteMeta
        title="PQC Bandwidth & Latency Impact Calculator — Kojie Tools"
        description="Quantify the wire-level impact of FIPS 203/204/205 algorithms on TLS 1.3, IKEv2, and raw OT protocols. Real per-byte sizes from the standards (no rounding). Compares classical vs hybrid vs pure-PQC suites: handshake size, fragmentation at given MTU, link utilization, added round-trip latency. For SCADA, jump-server, vendor-RMT, and field-device planners."
        path="/pqc-bandwidth"
        keywords="PQC bandwidth calculator, ML-KEM-768 size, ML-DSA-65 signature size, SLH-DSA bandwidth, TLS 1.3 hybrid handshake, IKEv2 PQC, post-quantum TLS overhead, OT MTU fragmentation, CNSA 2.0 bandwidth impact, FIPS 203 ciphertext size, FIPS 204 signature size, FIPS 205 SLH-DSA size"
        jsonLd={{
          "@context": "https://schema.org",
          "@type": "SoftwareApplication",
          name: "PQC Bandwidth & Latency Impact Calculator",
          applicationCategory: "SecurityApplication",
          operatingSystem: "Web",
          url: "https://kojie.works/kojie-tools/pqc-bandwidth",
          offers: { "@type": "Offer", price: "0", priceCurrency: "USD" },
        }}
      />
      <div style={{ background: bg, color: fg, minHeight: "100vh", fontFamily: "'Raleway', system-ui, sans-serif" }}>
        <div style={{ maxWidth: 1240, margin: "0 auto", padding: "32px 22px 64px" }}>

          <div style={{ display: "flex", alignItems: "center", gap: 12, marginBottom: 8 }}>
            <Activity style={{ width: 28, height: 28, color: teal }} aria-hidden="true" />
            <h1 style={{ fontFamily: "'Cormorant Garamond', serif", fontSize: 38, lineHeight: 1.1, margin: 0 }}>
              PQC Bandwidth & Latency Impact
            </h1>
          </div>
          <p style={{ color: muted, fontSize: 15, lineHeight: 1.55, margin: "0 0 8px", maxWidth: 920 }}>
            Quantifies the wire-level impact of FIPS 203 / 204 / 205 on TLS 1.3, IKEv2, and raw OT protocols.
            All algorithm sizes are taken directly from the standards (FIPS 203 Table 3, FIPS 204/205 Table 1) — no rounding.
            Protocol envelopes are derived from RFC 8446 / RFC 7296 with explicit per-message line items.
          </p>
          <p style={{ color: mutedHi, fontSize: 14, margin: "0 0 22px", maxWidth: 920 }}>
            Use this before you commit a suite for a SCADA segment, jump server, or vendor-RMT tunnel.
            Pure ML-DSA-87 + ML-KEM-1024 (CNSA 2.0) creates ≈9–10 IP fragments per TLS handshake at 1500-byte MTU — that is fine for a 1 Gbps plant LAN and broken for a 256-byte serial field link.
          </p>

          {/* Inputs */}
          <h2 style={{ fontFamily: "'Cormorant Garamond', serif", fontSize: 26, margin: "8px 0 12px" }}>Link & workload</h2>
          <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(180px, 1fr))", gap: 12, marginBottom: 18 }}>
            <Field label="Protocol" hint="RFC 8446 / RFC 7296 / raw">
              <select value={protocol} onChange={e => setProtocol(e.target.value as ProtocolId)} style={input}>
                {PROTOCOLS.map(p => <option key={p.id} value={p.id}>{p.label}</option>)}
              </select>
            </Field>
            <Field label="Handshakes per second" hint="full TLS / IKE renegotiations across the link">
              <input type="number" min={0} step={0.1} value={inputs.handshakesPerSec}
                onChange={e => setInputs({ ...inputs, handshakesPerSec: Math.max(0, Number(e.target.value) || 0) })} style={input} />
            </Field>
            <Field label="Link bandwidth (Mbps)" hint="100 = OT plant LAN; 1000 = data center; 0.0192 = 19.2 kbps serial">
              <input type="number" min={0} step={0.001} value={inputs.linkBps / 1_000_000}
                onChange={e => setInputs({ ...inputs, linkBps: Math.max(0, (Number(e.target.value) || 0) * 1_000_000) })} style={input} />
            </Field>
            <Field label="MTU (bytes)" hint="1500 Ethernet · 256 typical OT serial · 1280 IPv6 floor">
              <input type="number" min={64} step={1} value={inputs.mtuBytes}
                onChange={e => setInputs({ ...inputs, mtuBytes: Math.max(64, Math.floor(Number(e.target.value) || 64)) })} style={input} />
            </Field>
            <Field label="RTT (round-trip ms)" hint="2 ms LAN · 50 ms WAN · 600 ms satellite — one full there-and-back cycle">
              <input type="number" min={0} step={0.1} value={inputs.rttMs}
                onChange={e => setInputs({ ...inputs, rttMs: Math.max(0, Number(e.target.value) || 0) })} style={input} />
            </Field>
          </div>
          <p style={{ color: muted, fontSize: 13, margin: "0 0 22px" }}>
            <strong style={{ color: mutedHi }}>{proto.label}</strong> — {proto.notes} <span style={{ color: gold, fontFamily: "'Space Mono', monospace" }}>· {proto.cite}</span>
          </p>

          {/* Suite columns */}
          <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 16, marginBottom: 24 }}>
            <SuiteColumn
              side="pre"
              title="Pre-quantum suite"
              accent={gold}
              suite={pre}
              onChange={setPre}
              onPreset={id => applySuite("pre", id)}
              result={preR}
              proto={proto}
            />
            <SuiteColumn
              side="post"
              title="Post-quantum suite"
              accent={teal}
              suite={post}
              onChange={setPost}
              onPreset={id => applySuite("post", id)}
              result={postR}
              proto={proto}
            />
          </div>

          {/* Delta strip */}
          {preR.ok && postR.ok && (
            <DeltaStrip pre={preR} post={postR} inputs={inputs} />
          )}

          {/* Sources */}
          <h2 style={{ fontFamily: "'Cormorant Garamond', serif", fontSize: 26, margin: "28px 0 12px" }}>Algorithm size table (BYTES, from the standards)</h2>
          <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 14, marginBottom: 18 }}>
            <SizeTable kind="kem" />
            <SizeTable kind="sig" />
          </div>

          {/* Export + print */}
          <div style={{ display: "flex", gap: 8, marginBottom: 18 }}>
            <button onClick={exportJson} style={btnPrimary}><Download style={{ width: 14, height: 14 }} /> Export JSON report</button>
            <button onClick={() => window.print()} style={btnGhost}><Printer style={{ width: 14, height: 14 }} /> Print</button>
          </div>

          {/* Honest disclosures */}
          <div style={{ background: cardDeep, border: `1px dashed ${border}`, borderRadius: 12, padding: 14, color: mutedHi, fontSize: 13, lineHeight: 1.55 }}>
            <div style={{ display: "flex", gap: 8, alignItems: "center", marginBottom: 8 }}>
              <ShieldCheck style={{ width: 18, height: 18, color: teal }} aria-hidden="true" />
              <strong style={{ fontFamily: "'Space Mono', monospace", color: teal, letterSpacing: "0.08em", textTransform: "uppercase", fontSize: 13 }}>Honest disclosures</strong>
            </div>
            <ul style={{ margin: 0, paddingLeft: 18 }}>
              <li><strong>X.509 envelope is modelled at 350 B base + key + signature</strong>, the midpoint of the 200–500 B range reported by IETF draft-ietf-tls-cert-abridge §1 and Cloudflare's "Sizing Up Post-Quantum Signatures" (Westerbaan, 2021). Real certs vary with extensions (SAN list, CT SCTs, AIA URLs). Treat handshake totals as ±10 %.</li>
              <li><strong>Falcon and ECDSA-DER signatures are variable-length.</strong> We use the spec's stated mean. Worst-case Falcon-512 σ is 690 B vs the 666 B average shown.</li>
              <li><strong>TLS 1.3 framing constants (record/handshake/extension headers) are derived from RFC 8446</strong> §4 and aggregated as a single 30 B extension overhead — adequate for a planning estimate, not a packet capture.</li>
              <li><strong>Latency model</strong>: <code>handshakeLatencyMs = rtts × RTT + txTimeMs</code>. Ignores TCP slow-start, certificate validation CPU time, and OCSP stapling fetch. Realistic floor, not ceiling.</li>
              <li><strong>Fragmentation count</strong>: <code>ceil(totalBytes / MTU)</code>. Ignores per-fragment IP header overhead (20 B each); add 20 B × (frags − 1) if you need exact wire bytes.</li>
              <li><strong>IKEv2 PQC layout</strong> uses <em>draft-ietf-ipsecme-ikev2-multiple-ke</em> as the assumed extension; until the draft is an RFC, vendor implementations may differ.</li>
            </ul>
          </div>

        </div>
      </div>
    </>
  );
}

// ────────────────────────────────────────────────────────────────────────────

function Field(props: { label: string; hint?: string; children: React.ReactNode }) {
  return (
    <label style={{ display: "block", background: card, border: `1px solid ${border}`, borderRadius: 10, padding: "10px 12px" }}>
      <div style={{ fontFamily: "'Space Mono', monospace", fontSize: 12, color: muted, letterSpacing: "0.06em", textTransform: "uppercase" }}>{props.label}</div>
      <div style={{ marginTop: 4 }}>{props.children}</div>
      {props.hint && <div style={{ fontSize: 11, color: muted, marginTop: 4 }}>{props.hint}</div>}
    </label>
  );
}

function SuiteColumn(props: {
  side: "pre" | "post";
  title: string;
  accent: string;
  suite: SuiteState;
  onChange: (s: SuiteState) => void;
  onPreset: (id: string) => void;
  result: ReturnType<typeof computeOrError>;
  proto: typeof PROTOCOLS[number];
}) {
  const { title, accent, suite, onChange, onPreset, result, proto } = props;
  return (
    <div style={{ background: card, border: `1px solid ${accent}40`, borderRadius: 12, padding: 14 }}>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "baseline", marginBottom: 10 }}>
        <h3 style={{ fontFamily: "'Cormorant Garamond', serif", fontSize: 22, margin: 0, color: accent }}>{title}</h3>
      </div>
      <select onChange={e => { if (e.target.value) onPreset(e.target.value); }} value="" style={{ ...input, marginBottom: 10 }} aria-label={`${title} preset`}>
        <option value="">Apply preset…</option>
        {SUITES.map(s => <option key={s.id} value={s.id}>{s.label}</option>)}
      </select>
      <div style={{ display: "grid", gridTemplateColumns: "1fr", gap: 8, marginBottom: 12 }}>
        <Field label="KEM / key exchange">
          <select value={suite.kemId} onChange={e => onChange({ ...suite, kemId: e.target.value })} style={input}>
            {KEMS.map(k => <option key={k.id} value={k.id}>{k.id} — pk {k.pk}B / ct {k.ct}B</option>)}
          </select>
        </Field>
        <Field label="Leaf (server) signature">
          <select value={suite.leafSigId} onChange={e => onChange({ ...suite, leafSigId: e.target.value })} style={input}>
            {SIGS.map(s => <option key={s.id} value={s.id}>{s.id} — pk {s.pk}B / σ {s.sig}B{s.variable ? " (avg)" : ""}</option>)}
          </select>
        </Field>
        <Field label="CA / intermediate signature (signs the leaf)">
          <select value={suite.caSigId} onChange={e => onChange({ ...suite, caSigId: e.target.value })} style={input}>
            {SIGS.map(s => <option key={s.id} value={s.id}>{s.id} — pk {s.pk}B / σ {s.sig}B{s.variable ? " (avg)" : ""}</option>)}
          </select>
        </Field>
      </div>
      {!result.ok ? (
        <div role="alert" style={{ background: "rgba(239,68,68,0.10)", border: "1px solid rgba(239,68,68,0.45)", color: "#fecaca", borderRadius: 8, padding: "8px 10px", fontSize: 13 }}>
          <AlertTriangle style={{ width: 14, height: 14, display: "inline", marginRight: 6 }} /> {result.error}
        </div>
      ) : (
        <>
          <div style={{ background: cardDeep, borderRadius: 8, padding: 10, marginBottom: 10 }}>
            <table style={{ width: "100%", fontSize: 13, borderCollapse: "collapse" }}>
              <tbody>
                {result.hs.parts.map(p => (
                  <tr key={p.label} style={{ borderBottom: `1px solid ${border}` }}>
                    <td style={{ padding: "4px 0", color: mutedHi }}>{p.label}</td>
                    <td style={{ padding: "4px 0", textAlign: "right", fontFamily: "'Space Mono', monospace", color: accent, fontWeight: 700 }}>{p.bytes} B</td>
                  </tr>
                ))}
                <tr>
                  <td style={{ padding: "6px 0", fontWeight: 700 }}>Total handshake</td>
                  <td style={{ padding: "6px 0", textAlign: "right", fontFamily: "'Space Mono', monospace", fontSize: 16, color: accent, fontWeight: 700 }}>{fmtBytes(result.hs.total)}</td>
                </tr>
              </tbody>
            </table>
          </div>
          <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 8, fontSize: 13 }}>
            <Stat label="Bandwidth used" value={fmtBps(result.bw.bitsPerSec)} sub={`${result.bw.pctOfLink.toFixed(2)}% of link`} accent={accent} />
            <Stat label="IP fragments / handshake" value={String(result.bw.fragmentsPerHandshake)} sub={`MTU ${(props.proto && "")}fragmentation`} accent={accent} />
            <Stat label="Handshake latency" value={`${result.bw.handshakeLatencyMs.toFixed(2)} ms`} sub={`${proto.rtts}-RTT + tx`} accent={accent} />
            <Stat label="TX time" value={`${result.bw.txTimeMs.toFixed(3)} ms`} sub="single handshake on link" accent={accent} />
          </div>
        </>
      )}
    </div>
  );
}

function Stat(props: { label: string; value: string; sub: string; accent: string }) {
  return (
    <div style={{ background: cardDeep, borderRadius: 8, padding: "8px 10px" }}>
      <div style={{ fontFamily: "'Space Mono', monospace", fontSize: 11, color: muted, letterSpacing: "0.06em", textTransform: "uppercase" }}>{props.label}</div>
      <div style={{ fontFamily: "'Space Mono', monospace", fontSize: 18, color: props.accent, fontWeight: 700 }}>{props.value}</div>
      <div style={{ fontSize: 11, color: muted }}>{props.sub}</div>
    </div>
  );
}

function DeltaStrip(props: {
  pre: { ok: true; hs: HandshakeBytes; bw: BandwidthOutputs };
  post: { ok: true; hs: HandshakeBytes; bw: BandwidthOutputs };
  inputs: BandwidthInputs;
}) {
  const dHs = props.post.hs.total - props.pre.hs.total;
  const dHsPct = props.pre.hs.total > 0 ? (props.post.hs.total / props.pre.hs.total - 1) * 100 : 0;
  const dBw = props.post.bw.bitsPerSec - props.pre.bw.bitsPerSec;
  const dLat = props.post.bw.handshakeLatencyMs - props.pre.bw.handshakeLatencyMs;
  const dFrag = props.post.bw.fragmentsPerHandshake - props.pre.bw.fragmentsPerHandshake;
  const linkAlarm = props.post.bw.pctOfLink > 5;
  return (
    <div style={{ background: card, border: `1px solid ${border}`, borderRadius: 12, padding: 14, marginTop: 4 }}>
      <h3 style={{ fontFamily: "'Cormorant Garamond', serif", fontSize: 22, margin: "0 0 10px" }}>Δ Pre → Post</h3>
      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(180px, 1fr))", gap: 10 }}>
        <Stat label="Handshake size delta" value={`${dHs >= 0 ? "+" : ""}${fmtBytes(Math.abs(dHs))} (${dHs >= 0 ? "+" : ""}${dHsPct.toFixed(0)}%)`} sub="post − pre" accent={dHs > 0 ? gold : teal} />
        <Stat label="Bandwidth delta" value={`${dBw >= 0 ? "+" : ""}${fmtBps(Math.abs(dBw))}`} sub={`at ${props.inputs.handshakesPerSec} HS/s`} accent={dBw > 0 ? gold : teal} />
        <Stat label="Latency delta" value={`${dLat >= 0 ? "+" : ""}${dLat.toFixed(2)} ms`} sub={`per handshake`} accent={dLat > 0 ? gold : teal} />
        <Stat label="Fragment delta" value={`${dFrag >= 0 ? "+" : ""}${dFrag}`} sub={`MTU ${props.inputs.mtuBytes} B`} accent={dFrag > 0 ? gold : teal} />
        <Stat label="Post-quantum link load" value={`${props.post.bw.pctOfLink.toFixed(2)}%`} sub={linkAlarm ? "⚠ over 5% — review" : "within budget"} accent={linkAlarm ? danger : teal} />
      </div>
      {props.post.bw.fragmentsPerHandshake > 1 && (
        <div role="status" style={{ marginTop: 12, color: mutedHi, fontSize: 13, lineHeight: 1.5, background: cardDeep, borderRadius: 8, padding: 10, border: `1px solid ${border}` }}>
          <strong style={{ color: gold }}>Fragmentation alert:</strong> the post-quantum handshake exceeds the path MTU and will fragment into {props.post.bw.fragmentsPerHandshake} IP datagrams.
          OT firewalls and old NAT gateways frequently drop fragments — verify path-MTU discovery (RFC 8201) is enabled end-to-end before deploying. For DNP3/Modbus over serial, this suite is not viable.
        </div>
      )}
    </div>
  );
}

function SizeTable({ kind }: { kind: "kem" | "sig" }) {
  const rows = kind === "kem" ? KEMS : SIGS;
  return (
    <div style={{ background: card, border: `1px solid ${border}`, borderRadius: 12, padding: 12, overflowX: "auto" }}>
      <h3 style={{ fontFamily: "'Cormorant Garamond', serif", fontSize: 20, margin: "0 0 8px", color: kind === "kem" ? teal : violet }}>
        {kind === "kem" ? "KEMs / Key Exchange" : "Signatures"}
      </h3>
      <table style={{ width: "100%", fontSize: 12, borderCollapse: "collapse" }}>
        <thead>
          <tr style={{ color: muted, fontFamily: "'Space Mono', monospace" }}>
            <th style={{ textAlign: "left", padding: "4px 6px" }}>ID</th>
            <th style={{ textAlign: "right", padding: "4px 6px" }}>pk</th>
            <th style={{ textAlign: "right", padding: "4px 6px" }}>{kind === "kem" ? "ct" : "σ"}</th>
            <th style={{ textAlign: "left", padding: "4px 6px" }}>Cite</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((r: typeof KEMS[number] | typeof SIGS[number]) => (
            <tr key={r.id} style={{ borderTop: `1px solid ${border}` }}>
              <td style={{ padding: "4px 6px", color: r.family === "pqc" ? teal : r.family === "hybrid" ? violet : mutedHi }}>{r.id}</td>
              <td style={{ padding: "4px 6px", textAlign: "right", fontFamily: "'Space Mono', monospace", color: mutedHi }}>{r.pk}</td>
              <td style={{ padding: "4px 6px", textAlign: "right", fontFamily: "'Space Mono', monospace", color: mutedHi }}>
                {kind === "kem" ? (r as typeof KEMS[number]).ct : (r as typeof SIGS[number]).sig}
                {kind === "sig" && (r as typeof SIGS[number]).variable ? "*" : ""}
              </td>
              <td style={{ padding: "4px 6px", color: muted, fontSize: 11 }}>{r.cite}</td>
            </tr>
          ))}
        </tbody>
      </table>
      {kind === "sig" && <div style={{ fontSize: 11, color: muted, marginTop: 6 }}>* variable-length; value shown is the spec mean.</div>}
    </div>
  );
}

const input: React.CSSProperties = {
  background: cardDeep,
  color: fg,
  border: `1px solid ${border}`,
  borderRadius: 6,
  padding: "6px 8px",
  fontSize: 13,
  width: "100%",
  fontFamily: "inherit",
};
const btnGhost: React.CSSProperties = {
  background: "transparent", color: mutedHi, border: `1px solid ${border}`,
  borderRadius: 8, padding: "6px 12px", cursor: "pointer", fontSize: 13,
  fontFamily: "inherit", display: "inline-flex", alignItems: "center", gap: 6,
};
const btnPrimary: React.CSSProperties = {
  background: teal, color: "#001712", border: "none", borderRadius: 8,
  padding: "6px 12px", cursor: "pointer", fontSize: 13, fontWeight: 700,
  fontFamily: "inherit", display: "inline-flex", alignItems: "center", gap: 6,
};
