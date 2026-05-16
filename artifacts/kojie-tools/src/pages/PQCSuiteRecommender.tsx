import { useMemo, useState } from "react";
import { Layers, Download, ShieldCheck, AlertTriangle, CheckCircle2, XCircle } from "lucide-react";
import SiteMeta from "@/components/SiteMeta";
import { PROTOCOLS } from "@/data/pqcBandwidth";
import {
  rankSuites,
  type Regime, type Maturity, type HardwareTier, type RecommenderConstraints, type SuiteScoreRow,
} from "@/data/pqcSuiteRecommender";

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

function downloadText(filename: string, mime: string, text: string) {
  const blob = new Blob([text], { type: mime });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url; a.download = filename; a.click();
  URL.revokeObjectURL(url);
}

export default function PQCSuiteRecommender() {
  const [regime, setRegime] = useState<Regime>("general");
  const [hwTier, setHwTier] = useState<HardwareTier>("server");
  const [protocolId, setProtocolId] = useState<"tls13" | "ikev2" | "raw">("tls13");
  const [hsPerSec, setHsPerSec] = useState(5);
  const [linkMbps, setLinkMbps] = useState(100);
  const [mtuBytes, setMtuBytes] = useState(1500);
  const [rttMs, setRttMs] = useState(2);
  const [maxBytes, setMaxBytes] = useState(0);
  const [maxLatMs, setMaxLatMs] = useState(0);
  const [maxLinkPct, setMaxLinkPct] = useState(0);
  const [maxMaturity, setMaxMaturity] = useState<Maturity>("draft");
  const [showFailed, setShowFailed] = useState(true);

  const protocol = useMemo(() => PROTOCOLS.find(p => p.id === protocolId)!, [protocolId]);

  const constraints: RecommenderConstraints = useMemo(() => ({
    protocol,
    regime,
    hardwareTier: hwTier,
    maxHandshakeBytes: Math.max(0, Math.floor(maxBytes)),
    maxLatencyMs: Math.max(0, maxLatMs),
    maxLinkPct: Math.max(0, maxLinkPct),
    maxMaturity,
    bandwidth: {
      handshakesPerSec: Math.max(0, hsPerSec),
      linkBps: Math.max(0, linkMbps) * 1_000_000,
      mtuBytes: Math.max(64, Math.floor(mtuBytes)),
      rttMs: Math.max(0, rttMs),
    },
  }), [protocol, regime, hwTier, maxBytes, maxLatMs, maxLinkPct, maxMaturity, hsPerSec, linkMbps, mtuBytes, rttMs]);

  const ranked = useMemo(() => rankSuites(constraints), [constraints]);
  const eligible = ranked.filter(r => !r.hardFail);
  const ineligible = ranked.filter(r => r.hardFail);

  function exportMarkdown() {
    const lines: string[] = [];
    lines.push(`# PQC Hybrid Suite Recommender — Result`);
    lines.push(``);
    lines.push(`Generated ${new Date().toISOString()} · Kojie.works`);
    lines.push(``);
    lines.push(`## Constraints`);
    lines.push(``);
    lines.push(`- Regime: **${regime}**`);
    lines.push(`- Hardware tier: **${hwTier}**`);
    lines.push(`- Protocol: ${protocol.label} (${protocol.cite})`);
    lines.push(`- Link: ${linkMbps} Mbps · ${hsPerSec} hs/s · MTU ${mtuBytes} B · RTT ${rttMs} ms`);
    lines.push(`- Caps: bytes ${maxBytes || "—"} · latency ${maxLatMs || "—"} ms · link ${maxLinkPct || "—"} % · maturity ≤ ${maxMaturity}`);
    lines.push(``);
    lines.push(`## Eligible suites (ranked)`);
    lines.push(``);
    if (!eligible.length) lines.push(`_None — every catalog suite hard-fails at least one constraint._`);
    for (let i = 0; i < eligible.length; i++) {
      const r = eligible[i];
      lines.push(`### ${i + 1}. ${r.candidate.label}  · score ${r.score.toFixed(1)} / 100`);
      lines.push(``);
      lines.push(`- KEM: \`${r.candidate.kemId}\` · leaf: \`${r.candidate.leafSigId}\` · CA: \`${r.candidate.caSigId}\``);
      lines.push(`- PQ category: ${r.candidate.pqCategory ?? "classical"} · Maturity: ${r.candidate.maturity}`);
      lines.push(`- Handshake: ${r.totalBytes} B · Fragments: ${r.fragments} · Link: ${r.pctOfLink.toFixed(2)} % · Latency: ${r.latencyMs.toFixed(2)} ms`);
      lines.push(`- Rationale: ${r.candidate.rationale}`);
      lines.push(`- Sources: ${r.candidate.cite.join("; ")}`);
      lines.push(``);
    }
    lines.push(`## Ineligible suites (hard-failed) — surfaced per HONESTY rule`);
    lines.push(``);
    for (const r of ineligible) {
      const fails = r.checks.filter(c => !c.pass).map(c => c.label).join(", ");
      lines.push(`- **${r.candidate.label}** — failed: ${fails}`);
    }
    downloadText("pqc-suite-recommender.md", "text/markdown;charset=utf-8", lines.join("\n"));
  }

  return (
    <>
      <SiteMeta
        title="PQC Hybrid Suite Recommender — Kojie Tools"
        description="Rank classical, hybrid, and pure-PQC TLS 1.3 / IKEv2 suites against your bandwidth, latency, regulatory regime (CNSA 2.0 / CSfC / FIPS-only / general), and hardware tier constraints. Uses canonical FIPS 203/204/205 sizes; cites draft-ietf-tls-hybrid-design, NSA CNSA 2.0, CSfC Components List."
        path="/pqc-suite-recommender"
        keywords="PQC suite recommender, TLS 1.3 hybrid cipher, ML-KEM-768 ML-DSA-65, X25519MLKEM768, CNSA 2.0 suite, CSfC composition, FIPS 203 204 205 selector, post-quantum TLS configuration"
        jsonLd={{
          "@context": "https://schema.org",
          "@type": "SoftwareApplication",
          name: "PQC Hybrid Suite Recommender",
          applicationCategory: "SecurityApplication",
          operatingSystem: "Web",
          url: "https://kojie.works/kojie-tools/pqc-suite-recommender",
          offers: { "@type": "Offer", price: "0", priceCurrency: "USD" },
        }}
      />
      <div style={{ background: bg, color: fg, minHeight: "100vh", fontFamily: "'Raleway', system-ui, sans-serif" }}>
        <div style={{ maxWidth: 1240, margin: "0 auto", padding: "32px 22px 64px" }}>

          <div style={{ display: "flex", alignItems: "center", gap: 12, marginBottom: 8 }}>
            <Layers style={{ width: 28, height: 28, color: teal }} aria-hidden="true" />
            <h1 style={{ fontFamily: "'Cormorant Garamond', serif", fontSize: 38, lineHeight: 1.1, margin: 0 }}>
              PQC Hybrid Suite Recommender
            </h1>
          </div>
          <p style={{ color: muted, fontSize: 15, lineHeight: 1.55, margin: "0 0 22px", maxWidth: 920 }}>
            Rank classical, hybrid, and pure-PQC suites against your <em>actual</em> bandwidth, latency, regime, and hardware constraints. Uses canonical FIPS 203/204/205 byte
            sizes and the same handshake model as <a href="/pqc-bandwidth" style={{ color: teal }}>/pqc-bandwidth</a>. Hard-failed suites are surfaced (not hidden) so you can
            see exactly which constraint they tripped on — that is the HONESTY rule.
          </p>

          {/* Inputs */}
          <h2 style={{ fontFamily: "'Cormorant Garamond', serif", fontSize: 22, margin: "8px 0 10px" }}>Constraints</h2>
          <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(180px, 1fr))", gap: 10, marginBottom: 18 }}>
            <Field label="Regulatory regime">
              <select value={regime} onChange={e => setRegime(e.target.value as Regime)} style={input}>
                <option value="general">General / commercial</option>
                <option value="fips-only">FIPS-only (FIPS 203/204/205)</option>
                <option value="csfc">CSfC (Commercial Solutions for Classified)</option>
                <option value="cnsa-2.0">CNSA 2.0 (NSA, NSS)</option>
              </select>
            </Field>
            <Field label="Hardware tier">
              <select value={hwTier} onChange={e => setHwTier(e.target.value as HardwareTier)} style={input}>
                <option value="server">Server / data centre</option>
                <option value="rmt-jumphost">Vendor RMT jump-host</option>
                <option value="scada-plc">SCADA / PLC</option>
                <option value="rtu-serial">RTU / serial field device</option>
              </select>
            </Field>
            <Field label="Protocol">
              <select value={protocolId} onChange={e => setProtocolId(e.target.value as "tls13" | "ikev2" | "raw")} style={input}>
                {PROTOCOLS.map(p => <option key={p.id} value={p.id}>{p.label}</option>)}
              </select>
            </Field>
            <Field label="Max maturity">
              <select value={maxMaturity} onChange={e => setMaxMaturity(e.target.value as Maturity)} style={input}>
                <option value="stable">Stable only</option>
                <option value="draft">Draft OK</option>
                <option value="experimental">Anything (incl. experimental)</option>
              </select>
            </Field>
            <Field label="Handshakes / sec">
              <input type="number" min={0} step={0.1} value={hsPerSec} onChange={e => setHsPerSec(Math.max(0, Number(e.target.value) || 0))} style={input} />
            </Field>
            <Field label="Link (Mbps)">
              <input type="number" min={0} step={1} value={linkMbps} onChange={e => setLinkMbps(Math.max(0, Number(e.target.value) || 0))} style={input} />
            </Field>
            <Field label="MTU (bytes)">
              <input type="number" min={64} step={1} value={mtuBytes} onChange={e => setMtuBytes(Math.max(64, Math.floor(Number(e.target.value) || 64)))} style={input} />
            </Field>
            <Field label="RTT (round-trip ms)">
              <input type="number" min={0} step={0.1} value={rttMs} onChange={e => setRttMs(Math.max(0, Number(e.target.value) || 0))} style={input} />
            </Field>
            <Field label="Max handshake bytes (0 = no cap)">
              <input type="number" min={0} step={1} value={maxBytes} onChange={e => setMaxBytes(Math.max(0, Math.floor(Number(e.target.value) || 0)))} style={input} />
            </Field>
            <Field label="Max latency (ms, 0 = no cap)">
              <input type="number" min={0} step={0.1} value={maxLatMs} onChange={e => setMaxLatMs(Math.max(0, Number(e.target.value) || 0))} style={input} />
            </Field>
            <Field label="Max link % (0 = no cap)">
              <input type="number" min={0} step={0.1} value={maxLinkPct} onChange={e => setMaxLinkPct(Math.max(0, Number(e.target.value) || 0))} style={input} />
            </Field>
          </div>

          {/* Action bar */}
          <div style={{ display: "flex", flexWrap: "wrap", gap: 10, marginBottom: 16, alignItems: "center" }}>
            <span style={{ fontSize: 13, color: muted }}>
              {eligible.length} eligible · {ineligible.length} hard-failed
            </span>
            <span style={{ flex: 1 }} />
            <label style={{ display: "inline-flex", alignItems: "center", gap: 6, fontSize: 13, color: mutedHi }}>
              <input type="checkbox" checked={showFailed} onChange={e => setShowFailed(e.target.checked)} /> Show hard-failed suites
            </label>
            <button onClick={exportMarkdown} style={btnPrimary}><Download style={{ width: 14, height: 14 }} /> Export Markdown</button>
          </div>

          {/* Eligible */}
          <h2 style={{ fontFamily: "'Cormorant Garamond', serif", fontSize: 26, margin: "8px 0 10px" }}>Eligible suites — ranked</h2>
          {eligible.length === 0 && (
            <div role="alert" style={{ background: "rgba(239,68,68,0.10)", border: "1px solid rgba(239,68,68,0.45)", color: "#fecaca", borderRadius: 10, padding: 14, marginBottom: 18, fontSize: 14 }}>
              <strong>No catalog suite passes every constraint.</strong> Loosen one (regime, max maturity, max latency, max bytes) or expand the hardware tier — see the
              hard-failed list below for the closest near-misses.
            </div>
          )}
          <div style={{ display: "grid", gridTemplateColumns: "1fr", gap: 12, marginBottom: 24 }}>
            {eligible.map((r, i) => <SuiteCard key={r.candidate.id} row={r} rank={i + 1} />)}
          </div>

          {/* Ineligible */}
          {showFailed && ineligible.length > 0 && (
            <>
              <h2 style={{ fontFamily: "'Cormorant Garamond', serif", fontSize: 22, margin: "12px 0 8px" }}>Hard-failed suites <span style={{ fontSize: 14, color: muted }}>(closest first)</span></h2>
              <div style={{ display: "grid", gridTemplateColumns: "1fr", gap: 10 }}>
                {ineligible.map(r => <SuiteCard key={r.candidate.id} row={r} failed />)}
              </div>
            </>
          )}

          {/* Honest disclosures */}
          <div style={{ background: cardDeep, border: `1px dashed ${border}`, borderRadius: 12, padding: 14, marginTop: 18, color: mutedHi, fontSize: 13, lineHeight: 1.55 }}>
            <div style={{ display: "flex", gap: 8, alignItems: "center", marginBottom: 8 }}>
              <ShieldCheck style={{ width: 18, height: 18, color: teal }} aria-hidden="true" />
              <strong style={{ fontFamily: "'Space Mono', monospace", color: teal, letterSpacing: "0.08em", textTransform: "uppercase", fontSize: 13 }}>Honest disclosures</strong>
            </div>
            <ul style={{ margin: 0, paddingLeft: 18 }}>
              <li><strong>Composite score weights are explicit:</strong> bandwidth headroom 30 %, latency headroom 20 %, maturity 20 %, PQ category 30 %. We do <em>not</em> hide a hidden weight.</li>
              <li><strong>Hardware-tier eligibility is a curated heuristic.</strong> A vendor PLC may ship ML-KEM tomorrow; check the supplier CBOM, then promote the suite manually.</li>
              <li><strong>Regime &amp; FIPS-membership checks are conservative.</strong> Falcon is excluded from FIPS-only / CNSA 2.0 because FIPS 206 (FN-DSA) was a draft at scoring time. Re-evaluate after final.</li>
              <li><strong>Maturity is RFC stage + ecosystem support, not a security claim.</strong> Falcon is mathematically mature; the "draft" rating reflects FIPS 206 status only.</li>
              <li><strong>Hard-failed suites are surfaced</strong> with the failing checks named — never silently dropped.</li>
            </ul>
          </div>

        </div>
      </div>
    </>
  );
}

function SuiteCard({ row, rank, failed }: { row: SuiteScoreRow; rank?: number; failed?: boolean }) {
  const accent = failed ? danger : (rank === 1 ? teal : rank === 2 ? gold : violet);
  return (
    <div style={{ background: card, border: `1px solid ${border}`, borderLeft: `4px solid ${accent}`, borderRadius: 10, padding: 14, opacity: failed ? 0.78 : 1 }}>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "baseline", marginBottom: 6, flexWrap: "wrap", gap: 8 }}>
        <h3 style={{ fontFamily: "'Cormorant Garamond', serif", fontSize: 19, margin: 0 }}>
          {rank !== undefined && <span style={{ color: accent, fontFamily: "'Space Mono', monospace", marginRight: 8 }}>#{rank}</span>}
          {row.candidate.label}
        </h3>
        {!failed && (
          <div style={{ fontFamily: "'Space Mono', monospace", color: accent, fontSize: 14, fontWeight: 700 }}>
            score {row.score.toFixed(1)} / 100
          </div>
        )}
      </div>
      <div style={{ fontFamily: "'Space Mono', monospace", fontSize: 12, color: muted, marginBottom: 8 }}>
        kem={row.candidate.kemId} · leaf={row.candidate.leafSigId} · ca={row.candidate.caSigId} · cat={row.candidate.pqCategory ?? "classical"} · {row.candidate.maturity}
      </div>
      <p style={{ margin: "0 0 10px", color: mutedHi, fontSize: 13.5, lineHeight: 1.5 }}>{row.candidate.rationale}</p>

      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(140px, 1fr))", gap: 8, marginBottom: 10 }}>
        <Stat label="Handshake" value={`${row.totalBytes} B`} accent={teal} />
        <Stat label="Fragments" value={`${row.fragments}`} accent={gold} />
        <Stat label="Link" value={`${row.pctOfLink.toFixed(2)} %`} accent={violet} />
        <Stat label="Latency" value={`${row.latencyMs.toFixed(2)} ms`} accent={teal} />
      </div>

      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(220px, 1fr))", gap: 6 }}>
        {row.checks.map(c => (
          <div key={c.label} style={{
            display: "flex", gap: 6, alignItems: "flex-start",
            background: cardDeep, border: `1px solid ${c.pass ? "rgba(16,185,129,0.35)" : "rgba(239,68,68,0.45)"}`,
            borderRadius: 6, padding: "6px 8px", fontSize: 12, lineHeight: 1.4,
          }}>
            {c.pass
              ? <CheckCircle2 style={{ width: 14, height: 14, color: "#10b981", flex: "0 0 auto", marginTop: 2 }} aria-hidden="true" />
              : <XCircle style={{ width: 14, height: 14, color: danger, flex: "0 0 auto", marginTop: 2 }} aria-hidden="true" />}
            <div>
              <div style={{ color: mutedHi, fontFamily: "'Space Mono', monospace", fontSize: 11 }}>{c.label}</div>
              <div style={{ color: muted }}>{c.detail}</div>
            </div>
          </div>
        ))}
      </div>

      <div style={{ marginTop: 10, fontSize: 12, color: muted, fontFamily: "'Space Mono', monospace" }}>
        Sources: {row.candidate.cite.join(" · ")}
      </div>
    </div>
  );
}

function Field(props: { label: string; children: React.ReactNode }) {
  return (
    <label style={{ display: "block", background: cardDeep, border: `1px solid ${border}`, borderRadius: 8, padding: "8px 10px" }}>
      <div style={{ fontFamily: "'Space Mono', monospace", fontSize: 11, color: muted, letterSpacing: "0.06em", textTransform: "uppercase", marginBottom: 4 }}>{props.label}</div>
      {props.children}
    </label>
  );
}

function Stat({ label, value, accent }: { label: string; value: string; accent: string }) {
  return (
    <div style={{ background: cardDeep, border: `1px solid ${border}`, borderRadius: 8, padding: "6px 10px" }}>
      <div style={{ fontFamily: "'Space Mono', monospace", fontSize: 11, color: muted, letterSpacing: "0.06em", textTransform: "uppercase" }}>{label}</div>
      <div style={{ fontFamily: "'Space Mono', monospace", fontSize: 16, color: accent, fontWeight: 700 }}>{value}</div>
    </div>
  );
}

const input: React.CSSProperties = {
  background: "transparent", color: fg, border: "none", outline: "none",
  width: "100%", fontFamily: "'Space Mono', monospace", fontSize: 14,
};
const btnPrimary: React.CSSProperties = {
  background: teal, color: "#001712", border: "none", borderRadius: 8,
  padding: "6px 12px", cursor: "pointer", fontSize: 13, fontWeight: 700,
  fontFamily: "inherit", display: "inline-flex", alignItems: "center", gap: 6,
};
