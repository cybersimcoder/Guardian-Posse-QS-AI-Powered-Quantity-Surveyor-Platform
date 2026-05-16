import { useMemo, useState } from "react";
import { Gauge, Download, Printer, ShieldCheck, AlertTriangle } from "lucide-react";
import SiteMeta from "@/components/SiteMeta";
import { DIMENSIONS, MAX_LEVEL, summarize, type MaturityLevel } from "@/data/cryptoAgility";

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

const LEVEL_COLOR = ["#ef4444", "#f97316", "#eab308", "#84cc16", "#10b981"];

function downloadText(filename: string, mime: string, text: string) {
  const blob = new Blob([text], { type: mime });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url; a.download = filename; a.click();
  URL.revokeObjectURL(url);
}

export default function CryptoAgilityScorecard() {
  const initial: Record<string, MaturityLevel> = useMemo(
    () => Object.fromEntries(DIMENSIONS.map(d => [d.id, 1 as MaturityLevel])),
    [],
  );
  const [selections, setSelections] = useState<Record<string, MaturityLevel>>(initial);

  const summary = useMemo(() => summarize(selections), [selections]);

  function setLevel(id: string, level: MaturityLevel) {
    setSelections(prev => ({ ...prev, [id]: level }));
  }
  function setAll(level: MaturityLevel) {
    setSelections(Object.fromEntries(DIMENSIONS.map(d => [d.id, level])));
  }

  function exportMarkdown() {
    const lines: string[] = [];
    lines.push(`# Crypto-Agility Scorecard`);
    lines.push(``);
    lines.push(`Generated ${new Date().toISOString()} · Kojie.works Crypto-Agility Scorecard`);
    lines.push(``);
    lines.push(`## Summary`);
    lines.push(``);
    lines.push(`- **Score**: ${summary.totalScore} / ${summary.maxScore} (${summary.pct.toFixed(1)} %)`);
    lines.push(`- **Average maturity**: ${summary.avgLevel.toFixed(2)} / 4`);
    lines.push(`- **Tier**: ${summary.tier} — ${summary.tierName}`);
    lines.push(``);
    if (summary.flags.length) {
      lines.push(`## Honest disclosures triggered`);
      lines.push(``);
      for (const f of summary.flags) lines.push(`- ${f}`);
      lines.push(``);
    }
    lines.push(`## Per-dimension scores`);
    lines.push(``);
    lines.push(`| Dimension | Selected level | Gap to max | Sources |`);
    lines.push(`|---|---|---|---|`);
    for (const d of DIMENSIONS) {
      const sel = selections[d.id];
      if (sel === undefined) {
        lines.push(`| ${d.name} | **NOT RATED** | — | ${d.cite.join("; ")} |`);
        continue;
      }
      const indicator = d.ladder[sel].indicator;
      lines.push(`| ${d.name} | ${sel} (${d.ladder[sel].label}) | ${MAX_LEVEL - sel} | ${d.cite.join("; ")} |`);
      lines.push(`| _evidence_ | ${indicator} | | |`);
    }
    lines.push(``);
    lines.push(`## Weakest dimensions (biggest gap first)`);
    lines.push(``);
    for (const w of summary.weakest.slice(0, 5)) {
      lines.push(`- **${w.name}** — level ${w.level}, gap ${w.gap}`);
    }
    downloadText("crypto-agility-scorecard.md", "text/markdown;charset=utf-8", lines.join("\n"));
  }

  function exportJson() {
    const out = {
      generated: new Date().toISOString(),
      tool: "Kojie.works Crypto-Agility Scorecard",
      summary,
      dimensions: DIMENSIONS.map(d => {
        const sel = selections[d.id];
        return {
          id: d.id,
          name: d.name,
          rated: sel !== undefined,
          selectedLevel: sel ?? null,
          selectedIndicator: sel !== undefined ? d.ladder[sel].indicator : null,
          cite: d.cite,
        };
      }),
    };
    downloadText("crypto-agility-scorecard.json", "application/json", JSON.stringify(out, null, 2));
  }

  return (
    <>
      <SiteMeta
        title="Crypto-Agility Scorecard — Kojie Tools"
        description="Score your organisation's PQC migration readiness across 12 dimensions drawn from NIST IR 8547 IPD §3, NCCoE NIST SP 1800-38B, CISA Quantum-Readiness, and ENISA 2021. Five maturity levels per dimension with concrete observable indicators. Outputs Markdown + JSON evidence pack with citation-ready references."
        path="/crypto-agility-scorecard"
        keywords="crypto-agility scorecard, NIST IR 8547 maturity, NCCoE SP 1800-38, CISA quantum readiness, PQC migration maturity model, cryptographic agility CMMI, crypto-agility CISO assessment, OMB M-23-02 readiness scorecard"
        jsonLd={{
          "@context": "https://schema.org",
          "@type": "SoftwareApplication",
          name: "Crypto-Agility Scorecard",
          applicationCategory: "SecurityApplication",
          operatingSystem: "Web",
          url: "https://kojie.works/kojie-tools/crypto-agility-scorecard",
          offers: { "@type": "Offer", price: "0", priceCurrency: "USD" },
        }}
      />
      <div style={{ background: bg, color: fg, minHeight: "100vh", fontFamily: "'Raleway', system-ui, sans-serif" }}>
        <div style={{ maxWidth: 1240, margin: "0 auto", padding: "32px 22px 64px" }}>

          <div style={{ display: "flex", alignItems: "center", gap: 12, marginBottom: 8 }}>
            <Gauge style={{ width: 28, height: 28, color: teal }} aria-hidden="true" />
            <h1 style={{ fontFamily: "'Cormorant Garamond', serif", fontSize: 38, lineHeight: 1.1, margin: 0 }}>
              Crypto-Agility Scorecard
            </h1>
          </div>
          <p style={{ color: muted, fontSize: 15, lineHeight: 1.55, margin: "0 0 8px", maxWidth: 920 }}>
            Score your organisation's PQC migration readiness across {DIMENSIONS.length} dimensions drawn from NIST IR 8547 IPD §3 (crypto-agility properties),
            NCCoE NIST SP 1800-38B (Migration to PQC), CISA Quantum-Readiness, and ENISA 2021. Five maturity levels per dimension with <em>concrete, observable</em> indicators —
            no vague "do you do X?" questions.
          </p>
          <p style={{ color: mutedHi, fontSize: 14, margin: "0 0 22px", maxWidth: 920 }}>
            Output is a Markdown + JSON evidence pack with citation-ready references. Use it as the maturity baseline for your CISO board update and as the input to{" "}
            <a href="/pqc-migration-roadmap" style={{ color: teal }}>/pqc-migration-roadmap</a>. In-browser only — nothing leaves the page.
          </p>

          {/* Summary strip */}
          <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(180px, 1fr))", gap: 12, marginBottom: 18 }}>
            <Stat label="Score" value={`${summary.totalScore} / ${summary.maxScore}`} sub={`${summary.pct.toFixed(1)}%`} accent={teal} />
            <Stat label="Average maturity" value={summary.avgLevel.toFixed(2)} sub="0 → 4" accent={gold} />
            <Stat label="Tier" value={`Tier ${summary.tier}`} sub={summary.tierName} accent={LEVEL_COLOR[summary.tier - 1] ?? teal} />
            <Stat label="Weakest dimension" value={`L${summary.weakest[0]?.level ?? 0}`} sub={summary.weakest[0]?.name ?? "—"} accent={violet} />
          </div>

          {/* Honest flags */}
          {summary.flags.length > 0 && (
            <div role="alert" style={{ background: "rgba(239,68,68,0.10)", border: "1px solid rgba(239,68,68,0.45)", color: "#fecaca", borderRadius: 10, padding: "10px 14px", marginBottom: 18 }}>
              <div style={{ display: "flex", gap: 8, alignItems: "center", marginBottom: 6 }}>
                <AlertTriangle style={{ width: 18, height: 18 }} aria-hidden="true" />
                <strong>Structural risk flags</strong>
              </div>
              <ul style={{ margin: 0, paddingLeft: 18, fontSize: 13, lineHeight: 1.5 }}>
                {summary.flags.map(f => <li key={f}>{f}</li>)}
              </ul>
            </div>
          )}

          {/* Quick fill */}
          <div style={{ display: "flex", flexWrap: "wrap", gap: 8, marginBottom: 18 }}>
            <span style={{ fontSize: 13, color: muted, alignSelf: "center" }}>Bulk:</span>
            {[0, 1, 2, 3, 4].map(l => (
              <button key={l} onClick={() => setAll(l as MaturityLevel)} style={{ ...btnGhost, borderColor: `${LEVEL_COLOR[l]}70`, color: LEVEL_COLOR[l] }}>
                Set all to L{l}
              </button>
            ))}
            <span style={{ flex: 1 }} />
            <button onClick={exportMarkdown} style={btnPrimary}><Download style={{ width: 14, height: 14 }} /> Export Markdown</button>
            <button onClick={exportJson} style={btnGhost}><Download style={{ width: 14, height: 14 }} /> Export JSON</button>
            <button onClick={() => window.print()} style={btnGhost}><Printer style={{ width: 14, height: 14 }} /> Print</button>
          </div>

          {/* Dimensions */}
          <h2 style={{ fontFamily: "'Cormorant Garamond', serif", fontSize: 26, margin: "8px 0 12px" }}>Dimensions</h2>
          <div style={{ display: "grid", gridTemplateColumns: "1fr", gap: 14 }}>
            {DIMENSIONS.map(d => {
              const sel = selections[d.id] ?? 0;
              return (
                <div key={d.id} style={{ background: card, border: `1px solid ${border}`, borderLeft: `4px solid ${LEVEL_COLOR[sel]}`, borderRadius: 10, padding: 14 }}>
                  <div style={{ display: "flex", justifyContent: "space-between", alignItems: "baseline", marginBottom: 6, flexWrap: "wrap", gap: 8 }}>
                    <h3 style={{ fontFamily: "'Cormorant Garamond', serif", fontSize: 20, margin: 0 }}>{d.name}</h3>
                    <div style={{ fontFamily: "'Space Mono', monospace", fontSize: 12, color: muted }}>
                      {d.cite.join(" · ")}
                    </div>
                  </div>
                  <p style={{ color: muted, fontSize: 13, margin: "0 0 10px", lineHeight: 1.5 }}>{d.why}</p>

                  <div role="radiogroup" aria-label={`Maturity for ${d.name}`} style={{ display: "grid", gridTemplateColumns: "repeat(5, 1fr)", gap: 6, marginBottom: 8 }}>
                    {d.ladder.map(rung => {
                      const checked = rung.level === sel;
                      return (
                        <button
                          key={rung.level}
                          role="radio"
                          aria-checked={checked}
                          onClick={() => setLevel(d.id, rung.level)}
                          style={{
                            background: checked ? `${LEVEL_COLOR[rung.level]}25` : cardDeep,
                            border: `1px solid ${checked ? LEVEL_COLOR[rung.level] : border}`,
                            color: checked ? LEVEL_COLOR[rung.level] : mutedHi,
                            borderRadius: 8,
                            padding: "8px 10px",
                            cursor: "pointer",
                            fontSize: 12,
                            fontFamily: "inherit",
                            textAlign: "left",
                            lineHeight: 1.35,
                          }}
                        >
                          <div style={{ fontFamily: "'Space Mono', monospace", fontSize: 11, fontWeight: 700, marginBottom: 4 }}>L{rung.level} · {rung.label}</div>
                          <div>{rung.indicator}</div>
                        </button>
                      );
                    })}
                  </div>
                </div>
              );
            })}
          </div>

          {/* Honest disclosures */}
          <div style={{ background: cardDeep, border: `1px dashed ${border}`, borderRadius: 12, padding: 14, marginTop: 18, color: mutedHi, fontSize: 13, lineHeight: 1.55 }}>
            <div style={{ display: "flex", gap: 8, alignItems: "center", marginBottom: 8 }}>
              <ShieldCheck style={{ width: 18, height: 18, color: teal }} aria-hidden="true" />
              <strong style={{ fontFamily: "'Space Mono', monospace", color: teal, letterSpacing: "0.08em", textTransform: "uppercase", fontSize: 13 }}>Honest disclosures</strong>
            </div>
            <ul style={{ margin: 0, paddingLeft: 18 }}>
              <li>The scoring is unweighted: the average is a plain mean across dimensions. No dimension is silently boosted. If you weight dimensions differently in your governance, do it explicitly.</li>
              <li>NIST IR 8547 was an <strong>Initial Public Draft</strong> at the time of writing (Nov 2024); §3 ordering and indicator wording may shift in the final.</li>
              <li>NCCoE SP 1800-38B is a project deliverable, not a regulation. Use it as a defensible reference, not a binding control set.</li>
              <li>Tier mapping (Partial/Risk-Informed/Repeatable/Adaptive) borrows the NIST CSF 2.0 vocabulary for familiarity; this is an <em>analogy</em>, not a CSF tier assertion.</li>
              <li>Self-attestation is honest only when paired with evidence. Export the Markdown and attach packet captures, vendor letters, CI logs, or board minutes per row.</li>
            </ul>
          </div>

        </div>
      </div>
    </>
  );
}

function Stat(props: { label: string; value: string; sub: string; accent: string }) {
  return (
    <div style={{ background: card, border: `1px solid ${border}`, borderRadius: 10, padding: "10px 12px" }}>
      <div style={{ fontFamily: "'Space Mono', monospace", fontSize: 12, color: muted, letterSpacing: "0.06em", textTransform: "uppercase" }}>{props.label}</div>
      <div style={{ fontFamily: "'Space Mono', monospace", fontSize: 22, color: props.accent, fontWeight: 700, marginTop: 2 }}>{props.value}</div>
      <div style={{ fontSize: 12, color: muted }}>{props.sub}</div>
    </div>
  );
}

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
