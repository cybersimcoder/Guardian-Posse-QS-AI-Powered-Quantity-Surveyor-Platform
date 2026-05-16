import { useMemo, useState } from "react";
import { FileCheck2, Download, ShieldCheck, AlertTriangle, CheckCircle2, XCircle, Upload } from "lucide-react";
import SiteMeta from "@/components/SiteMeta";
import {
  ALL_SPECS, KEM_SPECS, SIG_SPECS,
  parseKatFile, verify, demoFixture,
  type AnySpec, type CheckResult,
} from "@/data/katVerifier";

const bg = "#080b0d";
const card = "#0f1316";
const cardDeep = "#0a0d10";
const border = "rgba(255,255,255,0.07)";
const fg = "#eef2f6";
const muted = "rgba(255,255,255,0.92)";
const mutedHi = "rgba(255,255,255,0.96)";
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

function specKey(s: AnySpec) { return `${s.family}|${s.paramSet}`; }

const MAX_UPLOAD_BYTES = 2 * 1024 * 1024; // 2 MiB — real CAVP .rsp files are tens of KB; cap protects against pasted blobs
const ALLOWED_EXTS = [".rsp", ".txt"];

export default function KATVerifier() {
  const [specSel, setSpecSel] = useState<string>(specKey(KEM_SPECS[1])); // ML-KEM-768
  const [text, setText] = useState<string>("");
  const [uploadError, setUploadError] = useState<string | null>(null);

  function handleFile(file: File | undefined | null) {
    setUploadError(null);
    if (!file) return;
    const lower = file.name.toLowerCase();
    if (!ALLOWED_EXTS.some(ext => lower.endsWith(ext))) {
      setUploadError(`Refused "${file.name}" — only ${ALLOWED_EXTS.join(", ")} files are accepted. The verifier expects a NIST CAVP-style Known-Answer-Test response file.`);
      return;
    }
    if (file.size > MAX_UPLOAD_BYTES) {
      setUploadError(`Refused "${file.name}" — file is ${(file.size / 1024).toFixed(0)} KiB, exceeds the ${(MAX_UPLOAD_BYTES / 1024 / 1024).toFixed(0)} MiB safety cap. CAVP .rsp files are tens of KiB; if yours is larger, paste only the relevant block.`);
      return;
    }
    const reader = new FileReader();
    reader.onerror = () => setUploadError(`Could not read "${file.name}". The browser returned a FileReader error.`);
    reader.onload = () => {
      const result = reader.result;
      if (typeof result !== "string") {
        setUploadError(`"${file.name}" did not decode as UTF-8 text. CAVP .rsp files are plain text.`);
        return;
      }
      // Reject obvious binary by sniffing for NUL bytes — .rsp is plain text only
      if (result.indexOf("\u0000") !== -1) {
        setUploadError(`"${file.name}" contains binary (NUL) bytes. Refused — CAVP .rsp files are plain text.`);
        return;
      }
      setText(result);
    };
    reader.readAsText(file);
  }

  const spec = ALL_SPECS.find(s => specKey(s) === specSel);
  const specError = spec === undefined
    ? `Selected parameter set "${specSel}" is not in the FIPS 203/204/205 spec table. Pick one from the dropdown.`
    : null;

  const report = useMemo(() => {
    if (!text.trim() || !spec) return null;
    const records = parseKatFile(text);
    return verify(spec, records);
  }, [text, spec]);

  function loadDemo() {
    if (!spec) return;
    setText(demoFixture(spec));
  }

  function exportMarkdown() {
    if (!report) return;
    const lines: string[] = [];
    lines.push(`# KAT Structural Verification Report`);
    lines.push(``);
    lines.push(`Generated ${new Date().toISOString()} · Kojie.works`);
    lines.push(``);
    lines.push(`## Spec under test`);
    lines.push(`- Family: ${report.spec.family}`);
    lines.push(`- Parameter set: ${report.spec.paramSet}`);
    lines.push(`- Citation: ${report.spec.cite}`);
    lines.push(``);
    lines.push(`## Summary`);
    lines.push(`- Records parsed: ${report.recordCount}`);
    lines.push(`- Checks passed: ${report.passed}`);
    lines.push(`- Warnings: ${report.warned}`);
    lines.push(`- Failures: ${report.failed}`);
    lines.push(`- Conformant (structural): **${report.conformant ? "YES" : "NO"}**`);
    lines.push(``);
    lines.push(`## Honest disclosures`);
    for (const f of report.flags) lines.push(`- ${f}`);
    lines.push(``);
    if (report.failed > 0 || report.warned > 0) {
      lines.push(`## Findings`);
      for (const r of report.results) {
        if (r.severity === "ok") continue;
        lines.push(`- [${r.severity.toUpperCase()}] record ${r.recordIndex} (count=${r.count ?? "?"}) field \`${r.field}\`: ${r.message}`);
      }
    }
    downloadText(`kat-verification-${report.spec.paramSet}.md`, "text/markdown;charset=utf-8", lines.join("\n"));
  }

  const visibleResults: CheckResult[] = report
    ? [
      ...report.results.filter(r => r.severity === "fail"),
      ...report.results.filter(r => r.severity === "warn"),
      ...report.results.filter(r => r.severity === "ok"),
    ]
    : [];

  return (
    <>
      <SiteMeta
        title="FIPS 203/204/205 KAT Structural Verifier — Kojie Tools"
        description="In-browser structural verifier for NIST CAVP-style Known-Answer-Test (.rsp) files for ML-KEM (FIPS 203), ML-DSA (FIPS 204), and SLH-DSA (FIPS 205). Checks field presence, hex validity, exact byte lengths, dk⊇ek embedding (FIPS 203 §7.1), and signed-message format. Honest about scope: structural conformance only."
        path="/kat-verifier"
        keywords="FIPS 203 KAT, FIPS 204 KAT, FIPS 205 KAT, ML-KEM verifier, ML-DSA verifier, SLH-DSA verifier, NIST CAVP, post-quantum implementation testing, .rsp file parser, ACVP"
        jsonLd={{
          "@context": "https://schema.org",
          "@type": "SoftwareApplication",
          name: "FIPS 203/204/205 KAT Structural Verifier",
          applicationCategory: "DeveloperApplication",
          operatingSystem: "Web",
          url: "https://kojie.works/kojie-tools/kat-verifier",
          offers: { "@type": "Offer", price: "0", priceCurrency: "USD" },
        }}
      />
      <div style={{ background: bg, color: fg, minHeight: "100vh", fontFamily: "'Raleway', system-ui, sans-serif" }}>
        <div style={{ maxWidth: 1240, margin: "0 auto", padding: "32px 22px 64px" }}>

          <div style={{ display: "flex", alignItems: "center", gap: 12, marginBottom: 8 }}>
            <FileCheck2 style={{ width: 28, height: 28, color: teal }} aria-hidden="true" />
            <h1 style={{ fontFamily: "'Cormorant Garamond', serif", fontSize: 38, lineHeight: 1.1, margin: 0 }}>
              FIPS 203/204/205 KAT Structural Verifier
            </h1>
          </div>
          <p style={{ color: muted, fontSize: 16, lineHeight: 1.6, margin: "0 0 22px", maxWidth: 920 }}>
            Paste a NIST CAVP <code style={{ color: gold }}>.rsp</code>-format Known-Answer-Test file emitted by your ML-KEM / ML-DSA / SLH-DSA implementation under test. The
            verifier checks <strong>structural conformance</strong> against FIPS 203 §8 / FIPS 204 §4 / FIPS 205 §11: every mandatory field present, every hex string
            well-formed, every byte length exactly matches the spec, sequential <code>count</code>, and the FIPS 203 §7.1
            <code> dk = (dk_PKE ‖ ek ‖ H(ek) ‖ z) </code> layout invariant. <strong>Does not run the algorithms</strong> — for algorithmic correctness, use NIST ACVP or the
            reference implementation. Browser-only; nothing uploaded.
          </p>

          {/* Inputs */}
          <div style={{ display: "grid", gridTemplateColumns: "minmax(220px, 320px) 1fr", gap: 12, marginBottom: 14 }}>
            <label style={{ display: "block", background: cardDeep, border: `1px solid ${border}`, borderRadius: 8, padding: "8px 10px" }}>
              <div style={{ fontFamily: "'Space Mono', monospace", fontSize: 11, color: muted, letterSpacing: "0.06em", textTransform: "uppercase", marginBottom: 4 }}>Parameter set</div>
              <select value={specSel} onChange={e => setSpecSel(e.target.value)} style={{ background: "transparent", color: fg, border: "none", outline: "none", width: "100%", fontFamily: "'Space Mono', monospace", fontSize: 14 }}>
                <optgroup label="ML-KEM (FIPS 203)">
                  {KEM_SPECS.map(s => <option key={specKey(s)} value={specKey(s)}>{s.paramSet}</option>)}
                </optgroup>
                <optgroup label="ML-DSA / SLH-DSA (FIPS 204 / 205)">
                  {SIG_SPECS.map(s => <option key={specKey(s)} value={specKey(s)}>{s.paramSet}</option>)}
                </optgroup>
              </select>
            </label>
            <div style={{ display: "flex", flexDirection: "column", gap: 6 }}>
              <div style={{ display: "flex", gap: 8, alignItems: "center", flexWrap: "wrap" }}>
                <label style={{ ...btnGhost, display: "inline-flex", alignItems: "center", gap: 6, cursor: "pointer" }}>
                  <Upload style={{ width: 14, height: 14 }} aria-hidden="true" />
                  Upload .rsp
                  <input
                    type="file"
                    accept=".rsp,.txt,text/plain"
                    onChange={e => { handleFile(e.target.files?.[0]); e.target.value = ""; }}
                    style={{ position: "absolute", width: 1, height: 1, opacity: 0, pointerEvents: "none" }}
                    aria-label="Upload a CAVP .rsp Known-Answer-Test file"
                  />
                </label>
                <button onClick={loadDemo} disabled={!spec} style={btnGhost}>Load synthetic demo{spec ? ` for ${spec.paramSet}` : ""}</button>
                <button onClick={() => { setText(""); setUploadError(null); }} style={btnGhost}>Clear</button>
                <span style={{ flex: 1 }} />
                <span style={{ fontFamily: "'Space Mono', monospace", fontSize: 11, color: muted }}>{spec ? spec.cite : "—"}</span>
              </div>
              {uploadError && (
                <div role="alert" style={{ background: "rgba(239,68,68,0.10)", border: "1px solid rgba(239,68,68,0.45)", borderRadius: 8, padding: "8px 10px", color: danger, fontSize: 13 }}>
                  <AlertTriangle style={{ width: 14, height: 14, display: "inline-block", verticalAlign: "-2px", marginRight: 6 }} aria-hidden="true" />
                  {uploadError}
                </div>
              )}
              <div style={{ fontSize: 12, color: muted, lineHeight: 1.5 }}>
                <strong style={{ color: mutedHi }}>File handling:</strong> upload is read entirely in your browser using <code style={{ color: gold }}>FileReader.readAsText</code> — nothing is sent to a server. Accepted extensions: <code>.rsp</code>, <code>.txt</code>. Max size 2 MiB. Binary files and files containing NUL bytes are rejected.
              </div>
              <div style={{ fontSize: 13, color: muted, lineHeight: 1.5 }}>
                Demo fixtures use zero-filled hex at the correct byte lengths so you can see the verifier work end-to-end. They are <strong>not</strong> real cryptographic test vectors.
              </div>
            </div>
          </div>

          <textarea
            value={text}
            onChange={e => setText(e.target.value)}
            placeholder={`# Paste a CAVP .rsp file here\ncount = 0\nz = ...\nd = ...\nek = ...\ndk = ...\nct = ...\nss = ...\n`}
            spellCheck={false}
            style={{
              width: "100%", minHeight: 220, resize: "vertical",
              background: cardDeep, color: fg, border: `1px solid ${border}`, borderRadius: 10,
              fontFamily: "'Space Mono', monospace", fontSize: 12, lineHeight: 1.5, padding: 12, marginBottom: 14,
            }}
          />

          {specError && (
            <div role="alert" style={{ background: "rgba(239,68,68,0.10)", border: "1px solid rgba(239,68,68,0.45)", borderRadius: 10, padding: 14, color: danger, fontSize: 14.5, marginBottom: 14 }}>
              <AlertTriangle style={{ width: 16, height: 16, display: "inline-block", verticalAlign: "-3px", marginRight: 6 }} aria-hidden="true" />
              {specError}
            </div>
          )}
          {!report && !specError && (
            <div style={{ background: cardDeep, border: `1px dashed ${border}`, borderRadius: 10, padding: 14, color: muted, fontSize: 13.5 }}>
              No input. Paste a .rsp file above, or click "Load synthetic demo" to see the verifier run end-to-end on a zero-filled fixture for the selected parameter set.
            </div>
          )}

          {report && (
            <>
              {/* Verdict */}
              <div role="status" style={{
                background: report.conformant ? "rgba(0,200,160,0.10)" : "rgba(239,68,68,0.10)",
                border: `1px solid ${report.conformant ? "rgba(0,200,160,0.45)" : "rgba(239,68,68,0.45)"}`,
                borderRadius: 12, padding: 14, marginBottom: 14,
              }}>
                <div style={{ display: "flex", alignItems: "center", gap: 8, marginBottom: 6 }}>
                  {report.conformant
                    ? <ShieldCheck style={{ width: 20, height: 20, color: teal }} aria-hidden="true" />
                    : <AlertTriangle style={{ width: 20, height: 20, color: danger }} aria-hidden="true" />}
                  <strong style={{ color: report.conformant ? teal : danger, fontFamily: "'Space Mono', monospace", letterSpacing: "0.06em" }}>
                    Structural conformance: {report.conformant ? "PASS" : "FAIL"}
                  </strong>
                </div>
                <div style={{ color: mutedHi, fontSize: 14.5, lineHeight: 1.5 }}>
                  {report.recordCount} record{report.recordCount === 1 ? "" : "s"} parsed · {report.passed} checks passed · {report.warned} warnings · <strong style={{ color: report.failed > 0 ? danger : teal }}>{report.failed} failures</strong>.
                  {!report.conformant && " Each failure is listed below with its record index, count, field, and the FIPS-spec rule violated."}
                </div>
              </div>

              {/* Stats */}
              <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(180px, 1fr))", gap: 10, marginBottom: 14 }}>
                <Stat label="Records parsed" value={String(report.recordCount)} accent={teal} />
                <Stat label="Checks passed"  value={String(report.passed)}      accent={teal} />
                <Stat label="Warnings"       value={String(report.warned)}      accent={gold} />
                <Stat label="Failures"       value={String(report.failed)}      accent={report.failed > 0 ? danger : teal} />
              </div>

              {/* Honest flags */}
              <div style={{ background: cardDeep, border: `1px dashed ${border}`, borderRadius: 12, padding: 14, marginBottom: 14 }}>
                <div style={{ display: "flex", gap: 8, alignItems: "center", marginBottom: 8 }}>
                  <ShieldCheck style={{ width: 18, height: 18, color: teal }} aria-hidden="true" />
                  <strong style={{ fontFamily: "'Space Mono', monospace", color: teal, letterSpacing: "0.08em", textTransform: "uppercase", fontSize: 13 }}>Honest disclosures</strong>
                </div>
                <ul style={{ margin: 0, paddingLeft: 18, color: mutedHi, fontSize: 14.5, lineHeight: 1.55 }}>
                  {report.flags.map(f => <li key={f}>{f}</li>)}
                </ul>
              </div>

              {/* Action bar */}
              <div style={{ display: "flex", flexWrap: "wrap", gap: 10, marginBottom: 14 }}>
                <button onClick={exportMarkdown} style={btnPrimary}><Download style={{ width: 14, height: 14 }} aria-hidden="true" /> Export Markdown report</button>
              </div>

              {/* Per-check table */}
              <h2 style={{ fontFamily: "'Cormorant Garamond', serif", fontSize: 22, margin: "12px 0 8px" }}>Checks</h2>
              <div style={{ overflowX: "auto" }}>
                <table style={{ width: "100%", borderCollapse: "collapse", fontFamily: "'Space Mono', monospace", fontSize: 12, color: mutedHi }}>
                  <thead>
                    <tr style={{ background: cardDeep, color: muted }}>
                      <th style={th}>#</th>
                      <th style={th}>count</th>
                      <th style={th}>field</th>
                      <th style={th}>severity</th>
                      <th style={th}>message</th>
                    </tr>
                  </thead>
                  <tbody>
                    {visibleResults.map((r, idx) => {
                      const sevColor = r.severity === "fail" ? danger : r.severity === "warn" ? gold : teal;
                      const Icon = r.severity === "fail" ? XCircle : r.severity === "warn" ? AlertTriangle : CheckCircle2;
                      return (
                        <tr key={`${r.recordIndex}-${r.field}-${idx}`} style={{ borderTop: `1px solid ${border}` }}>
                          <td style={td}>{r.recordIndex}</td>
                          <td style={td}>{r.count ?? "—"}</td>
                          <td style={{ ...td, color: violet }}>{r.field}</td>
                          <td style={{ ...td, color: sevColor }}>
                            <span style={{ display: "inline-flex", alignItems: "center", gap: 4 }}>
                              <Icon style={{ width: 12, height: 12 }} aria-hidden="true" />
                              {r.severity.toUpperCase()}
                            </span>
                          </td>
                          <td style={td}>{r.message}</td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </>
          )}

          {/* Honest about the model */}
          <div style={{ background: cardDeep, border: `1px dashed ${border}`, borderRadius: 12, padding: 14, color: mutedHi, fontSize: 13, lineHeight: 1.55, marginTop: 22 }}>
            <div style={{ display: "flex", gap: 8, alignItems: "center", marginBottom: 8 }}>
              <ShieldCheck style={{ width: 18, height: 18, color: teal }} aria-hidden="true" />
              <strong style={{ fontFamily: "'Space Mono', monospace", color: teal, letterSpacing: "0.08em", textTransform: "uppercase", fontSize: 13 }}>Scope honesty</strong>
            </div>
            <ul style={{ margin: 0, paddingLeft: 18 }}>
              <li><strong>Structural only.</strong> The verifier confirms field presence, hex well-formedness, exact byte lengths, count sequencing, and the FIPS 203 §7.1 dk⊇ek substring invariant. It does <em>not</em> execute KeyGen / Encaps / Decaps / Sign / Verify.</li>
              <li><strong>An implementation can pass this and still be wrong.</strong> A bug that emits structurally-valid but mathematically incorrect bytes will not be caught here. For algorithmic correctness, run NIST <a href="https://github.com/usnistgov/ACVP" style={{ color: teal }}>ACVP</a> or cross-check against a reference implementation (NIST PQC reference C, pq-crystals, OQS liboqs).</li>
              <li><strong>What it does catch quickly:</strong> wrong byte length (the most common integration bug after FIPS finalisation re-keyed many test vectors), missing fields, swapped pk/sk, malformed hex, off-by-one count gaps, missing implicit-rejection seed embedding in dk.</li>
              <li><strong>Demo fixtures are zero-filled.</strong> They are designed to make the verifier itself testable, not to validate any cryptographic property.</li>
            </ul>
          </div>

        </div>
      </div>
    </>
  );
}

function Stat({ label, value, accent }: { label: string; value: string; accent: string }) {
  return (
    <div style={{ background: card, border: `1px solid ${border}`, borderRadius: 10, padding: "10px 12px" }}>
      <div style={{ fontFamily: "'Space Mono', monospace", fontSize: 11, color: muted, letterSpacing: "0.06em", textTransform: "uppercase" }}>{label}</div>
      <div style={{ fontFamily: "'Space Mono', monospace", fontSize: 22, color: accent, fontWeight: 700, marginTop: 2 }}>{value}</div>
    </div>
  );
}

const btnPrimary: React.CSSProperties = {
  background: teal, color: "#001712", border: "none", borderRadius: 8,
  padding: "6px 12px", cursor: "pointer", fontSize: 13, fontWeight: 700,
  fontFamily: "inherit", display: "inline-flex", alignItems: "center", gap: 6,
};
const btnGhost: React.CSSProperties = {
  background: "transparent", color: fg, border: `1px solid ${border}`, borderRadius: 8,
  padding: "5px 10px", cursor: "pointer", fontSize: 12, fontFamily: "inherit",
};
const th: React.CSSProperties = { textAlign: "left", padding: "8px 10px", fontWeight: 700, letterSpacing: "0.04em" };
const td: React.CSSProperties = { padding: "8px 10px", verticalAlign: "top" };
