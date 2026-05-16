import { useMemo, useState } from "react";
import { Atom, Download, ShieldCheck, AlertTriangle } from "lucide-react";
import SiteMeta from "@/components/SiteMeta";
import {
  ALG_COSTS, MILESTONES, ADVERSARY_BUDGET_USD,
  evaluateHndl,
  type AlgorithmId, type AdversaryTier,
} from "@/data/hndlAdversary";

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

function fmtUsd(n: number): string {
  if (n >= 1e12) return `$${(n / 1e12).toFixed(2)} T`;
  if (n >= 1e9) return `$${(n / 1e9).toFixed(2)} B`;
  if (n >= 1e6) return `$${(n / 1e6).toFixed(2)} M`;
  if (n >= 1e3) return `$${(n / 1e3).toFixed(2)} k`;
  return `$${n.toFixed(0)}`;
}

function downloadText(filename: string, mime: string, text: string) {
  const blob = new Blob([text], { type: mime });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url; a.download = filename; a.click();
  URL.revokeObjectURL(url);
}

export default function HNDLAdversaryCost() {
  const [algId, setAlgId] = useState<AlgorithmId>("rsa-2048");
  const [captureYear, setCaptureYear] = useState(2026);
  const [confThru, setConfThru] = useState(2055);
  const [adversary, setAdversary] = useState<AdversaryTier>("nation-state");
  const [costPerQubitYear, setCostPerQubitYear] = useState(2_000);
  const [parallel, setParallel] = useState(1);

  const verdict = useMemo(() => evaluateHndl({
    algorithm: algId,
    captureYear,
    confidentialThroughYear: confThru,
    adversary,
    costPerPhysicalQubitYearUsd: Math.max(0, costPerQubitYear),
    parallelInstances: Math.max(1, Math.floor(parallel)),
  }), [algId, captureYear, confThru, adversary, costPerQubitYear, parallel]);

  const exposed = verdict.hndlExposed;
  const verdictColor = exposed ? danger : teal;

  function exportMarkdown() {
    const lines: string[] = [];
    lines.push(`# HNDL Adversary Cost Verdict`);
    lines.push(``);
    lines.push(`Generated ${new Date().toISOString()} · Kojie.works`);
    lines.push(``);
    lines.push(`## Inputs`);
    lines.push(`- Algorithm: ${verdict.alg.label}`);
    lines.push(`- Capture year: ${captureYear}`);
    lines.push(`- Confidential through: ${confThru}`);
    lines.push(`- Adversary tier: ${adversary} (annual budget cap ${fmtUsd(ADVERSARY_BUDGET_USD[adversary])})`);
    lines.push(`- Cost per physical qubit-year: $${costPerQubitYear.toLocaleString()}`);
    lines.push(`- Parallel attack instances: ${parallel}`);
    lines.push(``);
    lines.push(`## Resource estimate (per attack)`);
    lines.push(`- Logical qubits: ${verdict.alg.logicalQubits.toLocaleString()}`);
    lines.push(`- Physical qubits @ ${verdict.alg.physicalErrorRate}: ${verdict.alg.physicalQubits.toLocaleString()}`);
    lines.push(`- Wall-clock per attack: ${verdict.alg.wallClockHours} h`);
    if (verdict.alg.toffoliGates !== null) lines.push(`- Toffoli-gate count: ${verdict.alg.toffoliGates.toExponential(2)}`);
    lines.push(`- Cost per attack: ${fmtUsd(verdict.costPerAttackUsd)}`);
    lines.push(`- Annualised across ${parallel} instances: ${fmtUsd(verdict.totalAnnualUsd)}`);
    lines.push(`- Affordable for ${adversary}: ${verdict.affordableForAdversary ? "YES" : "NO"}`);
    lines.push(`- Earliest CRQC year (lower bound): ${verdict.earliestCrqcYearLowerBound}`);
    lines.push(``);
    lines.push(`## Verdict`);
    lines.push(`**HNDL exposure: ${exposed ? "HIGH" : "LOW (within current bounds)"}**`);
    lines.push(``);
    lines.push(`## Honest disclosures`);
    for (const f of verdict.flags) lines.push(`- ${f}`);
    lines.push(``);
    lines.push(`## Source`);
    lines.push(`- ${verdict.alg.cite}`);
    downloadText("hndl-adversary-cost.md", "text/markdown;charset=utf-8", lines.join("\n"));
  }

  return (
    <>
      <SiteMeta
        title="HNDL Adversary Cost Model — Kojie Tools"
        description="Quantitative Harvest-Now-Decrypt-Later risk model. Computes the adversary's compute cost (USD) and earliest crypto-relevant quantum computer year for RSA-2048/3072/4096 and ECDH/ECDSA P-256/384/521. Anchored to Gidney & Ekerå 2021 and Roetteler-Naehrig-Svore-Lauter 2017."
        path="/hndl-adversary-cost"
        keywords="HNDL adversary cost, harvest-now-decrypt-later quantum, Gidney Ekerå 2021, Roetteler Naehrig Svore Lauter, quantum resource estimate RSA, ECDLP quantum, CRQC timeline, post-quantum migration deadline, NSA CNSA 2.0 risk model"
        jsonLd={{
          "@context": "https://schema.org",
          "@type": "SoftwareApplication",
          name: "HNDL Adversary Cost Model",
          applicationCategory: "SecurityApplication",
          operatingSystem: "Web",
          url: "https://kojie.works/kojie-tools/hndl-adversary-cost",
          offers: { "@type": "Offer", price: "0", priceCurrency: "USD" },
        }}
      />
      <div style={{ background: bg, color: fg, minHeight: "100vh", fontFamily: "'Raleway', system-ui, sans-serif" }}>
        <div style={{ maxWidth: 1240, margin: "0 auto", padding: "32px 22px 64px" }}>

          <div style={{ display: "flex", alignItems: "center", gap: 12, marginBottom: 8 }}>
            <Atom style={{ width: 28, height: 28, color: teal }} aria-hidden="true" />
            <h1 style={{ fontFamily: "'Cormorant Garamond', serif", fontSize: 38, lineHeight: 1.1, margin: 0 }}>
              HNDL Adversary Cost Model
            </h1>
          </div>
          <p style={{ color: muted, fontSize: 15, lineHeight: 1.55, margin: "0 0 22px", maxWidth: 920 }}>
            Quantitative Harvest-Now-Decrypt-Later risk: given a captured ciphertext, what would it cost an adversary to break it once a fault-tolerant quantum computer is
            available, and is that year still inside your data-confidentiality window? Anchored to Gidney &amp; Ekerå 2021 (RSA factoring) and Roetteler-Naehrig-Svore-Lauter
            2017 (ECDLP). Every number cites the source paper and surfaces the assumption stack.
          </p>

          {/* Inputs */}
          <h2 style={{ fontFamily: "'Cormorant Garamond', serif", fontSize: 22, margin: "8px 0 10px" }}>Scenario</h2>
          <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(180px, 1fr))", gap: 10, marginBottom: 18 }}>
            <Field label="Captured algorithm">
              <select value={algId} onChange={e => setAlgId(e.target.value as AlgorithmId)} style={input}>
                {ALG_COSTS.map(a => <option key={a.id} value={a.id}>{a.label}</option>)}
              </select>
            </Field>
            <Field label="Capture year">
              <input type="number" min={1990} max={2100} step={1} value={captureYear} onChange={e => setCaptureYear(Math.floor(Number(e.target.value) || 0))} style={input} />
            </Field>
            <Field label="Must remain confidential through">
              <input type="number" min={1990} max={2150} step={1} value={confThru} onChange={e => setConfThru(Math.floor(Number(e.target.value) || 0))} style={input} />
            </Field>
            <Field label="Adversary tier">
              <select value={adversary} onChange={e => setAdversary(e.target.value as AdversaryTier)} style={input}>
                <option value="criminal">Criminal · ≤ $10 M / yr</option>
                <option value="well-funded">Well-funded · ≤ $1 B / yr</option>
                <option value="nation-state">Nation-state · ≤ $100 B / yr</option>
              </select>
            </Field>
            <Field label="$ / physical qubit-year">
              <input type="number" min={0} step={100} value={costPerQubitYear} onChange={e => setCostPerQubitYear(Math.max(0, Number(e.target.value) || 0))} style={input} />
            </Field>
            <Field label="Parallel attack instances">
              <input type="number" min={1} step={1} value={parallel} onChange={e => setParallel(Math.max(1, Math.floor(Number(e.target.value) || 1)))} style={input} />
            </Field>
          </div>

          {/* Verdict strip */}
          <div role="status" style={{
            background: exposed ? "rgba(239,68,68,0.10)" : "rgba(0,200,160,0.10)",
            border: `1px solid ${exposed ? "rgba(239,68,68,0.45)" : "rgba(0,200,160,0.45)"}`,
            borderRadius: 12, padding: 14, marginBottom: 16,
          }}>
            <div style={{ display: "flex", alignItems: "center", gap: 8, marginBottom: 6 }}>
              {exposed
                ? <AlertTriangle style={{ width: 20, height: 20, color: danger }} aria-hidden="true" />
                : <ShieldCheck style={{ width: 20, height: 20, color: teal }} aria-hidden="true" />}
              <strong style={{ color: verdictColor, fontFamily: "'Space Mono', monospace", letterSpacing: "0.06em" }}>
                HNDL exposure: {exposed ? "HIGH" : "LOW (within current bounds)"}
              </strong>
            </div>
            <div style={{ color: mutedHi, fontSize: 13.5, lineHeight: 1.5 }}>
              Earliest CRQC year (lower bound) for {verdict.alg.label}: <strong style={{ color: gold }}>{verdict.earliestCrqcYearLowerBound}</strong>.
              You require confidentiality through <strong>{confThru}</strong>.
              {exposed
                ? " The data is at risk: an adversary capturing today could plausibly decrypt within the protection window."
                : " The lower-bound CRQC year is after your protection window — necessary but not sufficient. Re-evaluate as new milestones land."}
            </div>
          </div>

          {/* Resource grid */}
          <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(180px, 1fr))", gap: 10, marginBottom: 16 }}>
            <Stat label="Logical qubits"      value={verdict.alg.logicalQubits.toLocaleString()} accent={teal} sub="Source paper estimate" />
            <Stat label={`Physical qubits @ ${verdict.alg.physicalErrorRate}`} value={verdict.alg.physicalQubits.toLocaleString()} accent={gold} sub="Surface code overhead" />
            <Stat label="Wall-clock / attack"  value={`${verdict.alg.wallClockHours} h`} accent={violet} sub="Per single decryption" />
            <Stat label="Toffoli gates"        value={verdict.alg.toffoliGates !== null ? verdict.alg.toffoliGates.toExponential(2) : "—"} accent={teal} sub="From source paper" />
            <Stat label="Cost / attack"        value={fmtUsd(verdict.costPerAttackUsd)} accent={gold} sub="Qubit-years × $/qubit-year" />
            <Stat label={`Annualised × ${parallel}`} value={fmtUsd(verdict.totalAnnualUsd)} accent={verdict.affordableForAdversary ? danger : teal} sub={verdict.affordableForAdversary ? "AFFORDABLE for adversary" : "Above adversary budget cap"} />
          </div>

          {/* Honest flags from verdict */}
          {verdict.flags.length > 0 && (
            <div style={{ background: cardDeep, border: `1px dashed ${border}`, borderRadius: 12, padding: 14, marginBottom: 16 }}>
              <div style={{ display: "flex", gap: 8, alignItems: "center", marginBottom: 8 }}>
                <ShieldCheck style={{ width: 18, height: 18, color: teal }} aria-hidden="true" />
                <strong style={{ fontFamily: "'Space Mono', monospace", color: teal, letterSpacing: "0.08em", textTransform: "uppercase", fontSize: 13 }}>Honest disclosures</strong>
              </div>
              <ul style={{ margin: 0, paddingLeft: 18, color: mutedHi, fontSize: 13.5, lineHeight: 1.55 }}>
                {verdict.flags.map(f => <li key={f}>{f}</li>)}
              </ul>
            </div>
          )}

          {/* Action bar */}
          <div style={{ display: "flex", flexWrap: "wrap", gap: 10, marginBottom: 24 }}>
            <button onClick={exportMarkdown} style={btnPrimary}><Download style={{ width: 14, height: 14 }} aria-hidden="true" /> Export Markdown verdict</button>
            <span style={{ flex: 1 }} />
          </div>

          {/* Source */}
          <h2 style={{ fontFamily: "'Cormorant Garamond', serif", fontSize: 22, margin: "12px 0 8px" }}>Source citation</h2>
          <div style={{ background: card, border: `1px solid ${border}`, borderRadius: 10, padding: 14, marginBottom: 18, fontSize: 13.5, color: mutedHi }}>
            {verdict.alg.cite}
            {verdict.alg.caveat && <div style={{ color: gold, marginTop: 6 }}>Caveat: {verdict.alg.caveat}</div>}
          </div>

          {/* Public roadmap milestones */}
          <h2 style={{ fontFamily: "'Cormorant Garamond', serif", fontSize: 22, margin: "12px 0 8px" }}>Public quantum-hardware milestones</h2>
          <div style={{ overflowX: "auto", marginBottom: 16 }}>
            <table style={{ width: "100%", borderCollapse: "collapse", fontFamily: "'Space Mono', monospace", fontSize: 12, color: mutedHi }}>
              <thead>
                <tr style={{ background: cardDeep, color: muted }}>
                  <th style={th}>Year</th>
                  <th style={th}>Vendor</th>
                  <th style={th}>What</th>
                  <th style={{ ...th, textAlign: "right" }}>Physical qubits</th>
                  <th style={{ ...th, textAlign: "right" }}>Logical qubits</th>
                  <th style={th}>Cite</th>
                </tr>
              </thead>
              <tbody>
                {MILESTONES.map(m => (
                  <tr key={`${m.year}-${m.vendor}-${m.what}`} style={{ borderTop: `1px solid ${border}` }}>
                    <td style={td}>{m.year}</td>
                    <td style={td}>{m.vendor}</td>
                    <td style={td}>{m.what}</td>
                    <td style={{ ...td, textAlign: "right" }}>{m.physicalQubits.toLocaleString()}</td>
                    <td style={{ ...td, textAlign: "right" }}>{m.logicalQubits === null ? "—" : m.logicalQubits.toLocaleString()}</td>
                    <td style={td}>{m.cite}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {/* Honest about the model */}
          <div style={{ background: cardDeep, border: `1px dashed ${border}`, borderRadius: 12, padding: 14, color: mutedHi, fontSize: 13, lineHeight: 1.55 }}>
            <div style={{ display: "flex", gap: 8, alignItems: "center", marginBottom: 8 }}>
              <ShieldCheck style={{ width: 18, height: 18, color: teal }} aria-hidden="true" />
              <strong style={{ fontFamily: "'Space Mono', monospace", color: teal, letterSpacing: "0.08em", textTransform: "uppercase", fontSize: 13 }}>Model honesty</strong>
            </div>
            <ul style={{ margin: 0, paddingLeft: 18 }}>
              <li><strong>This is not a forecast.</strong> "Earliest CRQC year" is the soonest a planning team should rule out, calibrated against publicly announced hardware milestones — not a prediction.</li>
              <li><strong>Cost model is qubit-years × $/qubit-year.</strong> Ignores classical pre/post-processing, refrigeration capex, and software maturity. Treat as an order-of-magnitude check, not a budget.</li>
              <li><strong>Cross-paper composition is flagged.</strong> ECDLP physical-qubit numbers combine [RNSL17] logical estimates with [GE2021] surface-code overhead at the same 10⁻³ error rate — surface as a planning estimate.</li>
              <li><strong>Vendor roadmap "target" rows</strong> (Starling 2029, Blue Jay 2033) are explicitly excluded from the log-linear extrapolation — only delivered milestones inform the lower bound.</li>
              <li><strong>Adversary budget caps are sanity bounds</strong>, not absolute ceilings. A nation-state pursuing a single high-value target is not constrained by amortised commercial costs.</li>
            </ul>
          </div>

        </div>
      </div>
    </>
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

function Stat({ label, value, accent, sub }: { label: string; value: string; accent: string; sub: string }) {
  return (
    <div style={{ background: card, border: `1px solid ${border}`, borderRadius: 10, padding: "10px 12px" }}>
      <div style={{ fontFamily: "'Space Mono', monospace", fontSize: 11, color: muted, letterSpacing: "0.06em", textTransform: "uppercase" }}>{label}</div>
      <div style={{ fontFamily: "'Space Mono', monospace", fontSize: 20, color: accent, fontWeight: 700, marginTop: 2 }}>{value}</div>
      <div style={{ fontSize: 12, color: muted }}>{sub}</div>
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
const th: React.CSSProperties = { textAlign: "left", padding: "8px 10px", fontWeight: 700, letterSpacing: "0.04em" };
const td: React.CSSProperties = { padding: "8px 10px" };
