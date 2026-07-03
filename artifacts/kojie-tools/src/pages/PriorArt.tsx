import { Fragment } from "react";
import { useLocation } from "wouter";
import { ArrowRight, FileText, ShieldCheck, Scale } from "lucide-react";
import SiteMeta from "@/components/SiteMeta";

export default function PriorArt() {
  const [, nav] = useLocation();

  const bg = "#080b0d";
  const card = "#0f1316";
  const cardDeep = "#0a0d10";
  const border = "rgba(255,255,255,0.07)";
  const muted = "rgba(255,255,255,0.7)";
  const mutedHi = "rgba(255,255,255,0.88)";
  const fg = "#eef2f6";
  const primary = "#00c8a0";
  const primaryDim = "rgba(0,200,160,0.10)";
  const primaryBorder = "rgba(0,200,160,0.25)";
  const gold = "#d4a843";
  const goldDim = "rgba(212,168,67,0.10)";
  const goldBorder = "rgba(212,168,67,0.30)";

  const display: React.CSSProperties = { fontFamily: "'Cormorant Garamond', Georgia, serif" };
  const mono: React.CSSProperties = { fontFamily: "'JetBrains Mono', monospace" };
  const body: React.CSSProperties = { fontFamily: "'Raleway', system-ui, sans-serif" };

  const sec = (n: string, t: string) => (
    <div style={{ display: "flex", alignItems: "baseline", gap: 12, marginBottom: 14 }}>
      <span style={{ ...mono, color: primary, fontSize: 11, letterSpacing: "0.18em" }}>§ {n}</span>
      <h2 style={{ ...display, color: fg, fontSize: 26, margin: 0, fontWeight: 500 }}>{t}</h2>
    </div>
  );

  const cite = (s: string) => <span style={{ ...mono, color: gold, fontSize: 12 }}>{s}</span>;

  const steps: Array<{ n: string; t: string; body: React.ReactNode }> = [
    {
      n: "1",
      t: "Sanitized prompt construction",
      body: <>Pattern-match against known prompt-injection signatures, normalize structure, log every detected attempt to an audit table — <em>before</em> any LLM is dispatched.</>,
    },
    {
      n: "2",
      t: "Independent multi-LLM dispatch",
      body: <>Submit the sanitized prompt to <strong>n ≥ 3</strong> (typically n = 4) independent LLMs from different vendors, different hardware, different training corpora. No shared inference state. Canonical set: xAI Grok Vision · OpenAI GPT-5 Vision · Google Gemini 2.5 Flash Vision · Anthropic Claude Sonnet Vision.</>,
    },
    {
      n: "3",
      t: "Numerical consensus gate — CV ≤ 1.0%",
      body: <>For each numerical field: weighted mean μ, standard deviation σ. Gate fails if coefficient of variation CV = σ/μ &gt; 1.0%. <strong>No silent fallback</strong> — failing the gate returns an explicit <code style={mono}>consensus_failure</code>.</>,
    },
    {
      n: "4",
      t: "Outlier rejection gate — |Mᵢ| > 3.5",
      body: <>Modified Z-score per agent: Mᵢ = 0.6745 × (xᵢ − x̃) / MAD. Agents with |Mᵢ| &gt; 3.5 are rejected. Step 3 is re-evaluated on the surviving votes. {cite("Iglewicz & Hoaglin 1993")}</>,
    },
    {
      n: "5",
      t: "Citation agreement gate — Fleiss' κ ≥ 0.75",
      body: <>For categorical / citation-bearing fields, compute Fleiss' kappa across all n agents. Gate fails if κ &lt; 0.75 (Landis-Koch "substantial agreement"). Failing returns <code style={mono}>citation_disagreement</code>. {cite("Fleiss 1971 · Landis & Koch 1977")}</>,
    },
    {
      n: "6",
      t: "Vote quorum gate — ≥ ⌈3n/4⌉",
      body: <>Surviving agreeing votes must meet quorum. For n = 4, ≥ 3 surviving agents must converge.</>,
    },
    {
      n: "7",
      t: "sha256-chained receipt emission",
      body: (
        <>
          Every passing answer emits a JSON receipt: <code style={mono}>query_received</code> → <code style={mono}>prompt_construction</code> → <code style={mono}>agent_votes</code> → <code style={mono}>verified_output</code>. Each block carries its <code style={mono}>parent</code> hash. Tamper-evident, persisted to durable storage, surfaced at <a href="/kojie-tools/audit-trail" style={{ color: primary }}>/audit-trail</a>. {cite("NIST FIPS 180-4")}
        </>
      ),
    },
    {
      n: "8",
      t: "Named regulatory citation per gate",
      body: <>Every gate result is annotated with the citing regulation(s) that justify its inclusion: CV → NIST AI RMF MEASURE 2.5 · outlier → Iglewicz 1993 · κ → Fleiss 1971 + Landis-Koch · sha256 chain → FIPS 180-4 + EIA-649C · quorum → NQA-1 Req.3 · chain admissibility → 10 CFR 50.59 design-basis defensibility.</>,
    },
    {
      n: "9",
      t: "Self-application (\"eat your own dogfood\")",
      body: <>The system maintains its own CMII configuration baseline (project, software repos, spec CIs, approved baselines) in the same vault customers use. Public <a href="/kojie-tools/trust" style={{ color: primary }}>/trust</a> page surfaces live self-baseline + frameworks-applied-to-self scores (NIST CSF 2.0 tier · IEC 62443 SL · NIST AI RMF GOVERN/MAP/MEASURE/MANAGE · 10 CFR 73.54 CDA self-screen).</>,
    },
    {
      n: "10",
      t: "No silent fallback",
      body: <>Any gate failure produces an explicit, named failure mode. The system <strong>never</strong> returns a "best guess" when a gate fails. Deliberate design choice for regulatory defensibility; distinguishes the system from common LLM products that degrade gracefully into hallucination.</>,
    },
  ];

  const priorArt: Array<{ name: string; cite: string }> = [
    { name: "Modified Z-score outlier rejection", cite: "Iglewicz & Hoaglin (1993)" },
    { name: "Fleiss' kappa inter-rater agreement", cite: "Fleiss (1971)" },
    { name: "Landis & Koch agreement bands", cite: "Biometrics 33(1) (1977)" },
    { name: "SHA-256 cryptographic hash function", cite: "NIST FIPS 180-4 (2015)" },
    { name: "Hash-chained / Merkle-linked records", cite: "Merkle (1979)" },
    { name: "Multi-LLM ensembling / LLM-as-judge", cite: "Public literature 2023-2026" },
    { name: "Configuration Management discipline", cite: "EIA-649C · CMII Institute · NQA-1 Req.3" },
  ];

  const marks: Array<{ mark: string; classes: string }> = [
    { mark: "Verified AI Systems™",  classes: "Class 042 (SaaS) · Class 009 (software)" },
    { mark: "Worthy Lattice™",       classes: "Class 042 · Class 009" },
    { mark: "sovereign144™",         classes: "Class 042 · Class 009" },
    { mark: "Truth Algorithm™",      classes: "Class 042 · Class 009" },
    { mark: "Guardian QS™",          classes: "Class 042 · Class 009 · Class 035" },
  ];

  return (
    <>
      <SiteMeta
        title="Prior Art Disclosure — Verified AI Systems Composite Verification Pipeline | Kojie"
        description="Dated public defensive disclosure of the Verified AI Systems multi-agent verification pipeline. Establishes prior art under 35 U.S.C. § 102(a)(1). Composite system: 4× LLM consensus → CV gate → Modified Z outlier rejection → Fleiss κ citation gate → quorum → sha256-chained receipts → named regulatory citations."
        keywords="prior art disclosure, defensive publication, AI patent prior art, multi-agent verification, LLM consensus pipeline, sha256 audit chain, Fleiss kappa AI, verified AI systems, Guardian Posse LLC, Kojie Collins, 35 USC 102, regulatory AI"
        path="/legal/prior-art"
        jsonLd={[
          {
            "@context": "https://schema.org",
            "@type": "BreadcrumbList",
            itemListElement: [
              { "@type": "ListItem", position: 1, name: "Kojie", item: "https://kojie.works/kojie-tools" },
              { "@type": "ListItem", position: 2, name: "Legal", item: "https://kojie.works/kojie-tools/legal/prior-art" },
              { "@type": "ListItem", position: 3, name: "Prior Art Disclosure", item: "https://kojie.works/kojie-tools/legal/prior-art" },
            ],
          },
          {
            "@context": "https://schema.org",
            "@type": "TechArticle",
            headline: "Prior Art Disclosure — Verified AI Systems Composite Verification Pipeline",
            datePublished: "2026-05-28",
            dateModified: "2026-05-28",
            author:    { "@type": "Person",       name: "Kojie Collins" },
            publisher: { "@type": "Organization", name: "Guardian Posse, LLC" },
            inLanguage: "en-US",
            isAccessibleForFree: true,
            license: "https://creativecommons.org/publicdomain/zero/1.0/",
          },
        ]}
      />

      <div style={{ background: bg, color: fg, minHeight: "100vh", ...body, position: "relative", overflow: "hidden" }}>
        <link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Cormorant+Garamond:wght@400;600;700&family=Raleway:wght@400;500;600;700&family=JetBrains+Mono:wght@400;500;700&display=swap" />

        {/* Top accent bar */}
        <div style={{ height: 3, background: `linear-gradient(90deg, transparent 0%, ${primary} 30%, ${gold} 70%, transparent 100%)` }} />

        {/* Ambient glows */}
        <div style={{ position: "absolute", top: -80, left: "20%", width: 700, height: 380, background: "radial-gradient(ellipse, rgba(0,200,160,0.07) 0%, transparent 65%)", pointerEvents: "none" }} />
        <div style={{ position: "absolute", top: 120, right: -120, width: 580, height: 400, background: "radial-gradient(ellipse, rgba(212,168,67,0.07) 0%, transparent 65%)", pointerEvents: "none" }} />

        <div style={{ maxWidth: 980, margin: "0 auto", padding: "44px 24px 80px", position: "relative" }}>

          {/* Legal banner — the whole point of this page */}
          <div style={{ background: goldDim, border: `1px solid ${goldBorder}`, borderRadius: 12, padding: "14px 18px", marginBottom: 14, display: "flex", alignItems: "center", gap: 12 }}>
            <Scale style={{ width: 18, height: 18, color: gold, flexShrink: 0 }} />
            <p style={{ ...mono, fontSize: 11.5, color: mutedHi, margin: 0, letterSpacing: "0.05em", lineHeight: 1.5 }}>
              DATED PUBLIC DEFENSIVE DISCLOSURE · PUBLISHED 2026-05-28 · INTENDED AS PRIOR ART UNDER 35 U.S.C. § 102(a)(1) · GUARDIAN POSSE, LLC PRESERVES THE INVENTOR-DISCLOSURE GRACE PERIOD OF 35 U.S.C. § 102(b)(1)(A)
            </p>
          </div>

          {/* Immutable publication evidence — commit SHA anchors this document to a specific repo state */}
          <div style={{ background: cardDeep, border: `1px solid ${border}`, borderRadius: 10, padding: "12px 18px", marginBottom: 28, ...mono, fontSize: 11.5, color: muted, letterSpacing: "0.04em", lineHeight: 1.7 }}>
            <div style={{ color: primary, marginBottom: 4 }}>// PUBLICATION EVIDENCE</div>
            <div>source_commit&nbsp;&nbsp;= a3940410fa8f9da9e62c8a097390a96974913296</div>
            <div>commit_date&nbsp;&nbsp;&nbsp;&nbsp;= 2026-05-28T20:38:53Z</div>
            <div>publisher&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;= Guardian Posse, LLC</div>
            <div>canonical_url&nbsp;= https://kojie.works/kojie-tools/legal/prior-art</div>
            <div>mirror_artifact = /prior-art.md (this repository, root)</div>
          </div>

          {/* Header */}
          <div style={{ marginBottom: 36 }}>
            <p style={{ ...mono, fontSize: 11, color: primary, letterSpacing: "0.22em", margin: "0 0 14px" }}>
              GUARDIAN POSSE · LEGAL · PRIOR ART
            </p>
            <h1 style={{ ...display, fontSize: 48, lineHeight: 1.1, margin: "0 0 18px", fontWeight: 500, letterSpacing: "-0.01em" }}>
              Prior Art Disclosure — Composite Verification Pipeline
            </h1>
            <p style={{ color: mutedHi, fontSize: 16, lineHeight: 1.65, margin: "0 0 18px", maxWidth: 760 }}>
              The system described below is in commercial use by <strong>Guardian Posse, LLC</strong> as of the publication date of this document. Publication establishes dated public prior art so no third party may later obtain a patent on the composite pipeline herein. Guardian Posse, LLC retains its own right to file priority claims.
            </p>
            <div style={{ display: "flex", flexWrap: "wrap", gap: 18, ...mono, fontSize: 12, color: muted }}>
              <span><strong style={{ color: fg }}>Inventor:</strong> Kojie Collins</span>
              <span><strong style={{ color: fg }}>Assignee:</strong> Guardian Posse, LLC · Kansas City, KS</span>
              <span><strong style={{ color: fg }}>Conception date:</strong> on or before 2026-05-28</span>
            </div>
          </div>

          {/* Field of the Invention */}
          <section style={{ marginBottom: 36 }}>
            {sec("1", "Field of the Invention")}
            <p style={{ color: mutedHi, fontSize: 15, lineHeight: 1.7, margin: 0 }}>
              A system and method for producing cryptographically-receipted, regulatory-grade verified outputs from large language models (LLMs), targeted at engineering, compliance, and regulated-industry workflows where AI hallucinations carry legal, safety, or financial consequence.
            </p>
          </section>

          {/* Background — explicitly NOT claimed */}
          <section style={{ marginBottom: 36 }}>
            {sec("2", "Background — what is known in the art (NOT claimed)")}
            <p style={{ color: mutedHi, fontSize: 14, lineHeight: 1.65, margin: "0 0 14px" }}>
              The following components are pre-existing public knowledge and are <strong>not</strong> claimed by this disclosure:
            </p>
            <div style={{ background: cardDeep, border: `1px solid ${border}`, borderRadius: 10, overflow: "hidden" }}>
              {priorArt.map((p, i) => (
                <div key={i} style={{ display: "grid", gridTemplateColumns: "1fr auto", gap: 14, padding: "12px 18px", borderTop: i === 0 ? "none" : `1px solid ${border}`, alignItems: "center" }}>
                  <span style={{ color: fg, fontSize: 14 }}>{p.name}</span>
                  <span style={{ ...mono, color: gold, fontSize: 12 }}>{p.cite}</span>
                </div>
              ))}
            </div>
            <p style={{ color: muted, fontSize: 13, lineHeight: 1.6, margin: "14px 0 0" }}>
              Regulatory frameworks cited throughout: 10 CFR 50.59 · 10 CFR 73.54 · 10 CFR 20 · 10 CFR 173.431/.435 · NUREG-1575 (MARSSIM) · NIST CSF 2.0 · IEC 62443-3-3 · NIST AI RMF · NIST SP 800-52 · NIST SP 800-92 · DOE O 413.3B · EIA-748-D.
            </p>
          </section>

          {/* The novel pipeline */}
          <section style={{ marginBottom: 36 }}>
            {sec("3", "What is novel and disclosed here — the 10-step composite pipeline")}
            <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
              {steps.map((s) => (
                <div key={s.n} style={{ background: card, border: `1px solid ${border}`, borderRadius: 10, padding: "16px 20px" }}>
                  <div style={{ display: "flex", alignItems: "baseline", gap: 10, marginBottom: 6 }}>
                    <span style={{ ...mono, color: primary, fontSize: 11, letterSpacing: "0.12em", minWidth: 50 }}>STEP {s.n}</span>
                    <h3 style={{ ...display, color: fg, fontSize: 19, margin: 0, fontWeight: 500 }}>{s.t}</h3>
                  </div>
                  <p style={{ color: mutedHi, fontSize: 14, lineHeight: 1.65, margin: 0 }}>{s.body}</p>
                </div>
              ))}
            </div>
          </section>

          {/* Public implementation evidence */}
          <section style={{ marginBottom: 36 }}>
            {sec("4", "Specific implementation evidence (publicly deployed)")}
            <p style={{ color: mutedHi, fontSize: 14, lineHeight: 1.65, margin: "0 0 14px" }}>
              Live deployed implementation: <a href="https://kojie.works" style={{ color: primary }}>https://kojie.works</a>
            </p>
            <div style={{ background: cardDeep, border: `1px solid ${border}`, borderRadius: 10, overflow: "hidden", marginBottom: 16 }}>
              {[
                { p: "/math-verification", d: "Documents Steps 3-6 with worked DCGL-C14 example" },
                { p: "/audit-trail",       d: "Documents Step 7 with live sha256 hash-chain receipts" },
                { p: "/trust",             d: "Documents Step 9 with live CMII self-baseline" },
                { p: "/about",             d: "Documents inventor + thesis" },
              ].map((r, i) => (
                <div key={i} style={{ display: "grid", gridTemplateColumns: "200px 1fr", gap: 14, padding: "12px 18px", borderTop: i === 0 ? "none" : `1px solid ${border}`, alignItems: "center" }}>
                  <a href={`/kojie-tools${r.p}`} style={{ ...mono, color: primary, fontSize: 13 }}>{r.p}</a>
                  <span style={{ color: mutedHi, fontSize: 13 }}>{r.d}</span>
                </div>
              ))}
            </div>
            <p style={{ color: muted, fontSize: 13, lineHeight: 1.6, margin: 0 }}>
              Per-page <code style={mono}>VerificationBar</code> strip across all three product apps (Guardian QS · AutoSpec · Kojie Tools): pulsing teal <code style={mono}>VERIFIED AI · 4× agent consensus · CV ≤ 1.0% · Fleiss' κ ≥ 0.75 · sha256 receipted</code>. Source-of-record commits in the project repository establish dated, hash-anchored conception of every component above.
            </p>
          </section>

          {/* Brand marks */}
          <section style={{ marginBottom: 36 }}>
            {sec("5", "Brand marks — common-law use, ITU filings forthcoming")}
            <p style={{ color: mutedHi, fontSize: 14, lineHeight: 1.65, margin: "0 0 14px" }}>
              The following marks are in commercial use by Guardian Posse, LLC as of the publication date of this document. USPTO trademark applications on intent-to-use basis are to be filed.
            </p>
            <div style={{ background: cardDeep, border: `1px solid ${border}`, borderRadius: 10, overflow: "hidden" }}>
              {marks.map((m, i) => (
                <div key={i} style={{ display: "grid", gridTemplateColumns: "1fr auto", gap: 14, padding: "12px 18px", borderTop: i === 0 ? "none" : `1px solid ${border}`, alignItems: "center" }}>
                  <span style={{ ...display, color: fg, fontSize: 18 }}>{m.mark}</span>
                  <span style={{ ...mono, color: gold, fontSize: 12 }}>{m.classes}</span>
                </div>
              ))}
            </div>
          </section>

          {/* Legal effect */}
          <section style={{ marginBottom: 36 }}>
            {sec("6", "Intended legal effect of this disclosure")}
            <div style={{ background: primaryDim, border: `1px solid ${primaryBorder}`, borderRadius: 10, padding: "18px 22px" }}>
              <p style={{ color: mutedHi, fontSize: 14, lineHeight: 1.7, margin: "0 0 10px" }}>
                Publication of this document is intended to constitute a <strong>dated public disclosure</strong> available as prior art under <strong>35 U.S.C. § 102(a)(1)</strong>. To the extent a later-filed third-party patent application claims any element of the composite pipeline of Steps 1-10 above, this disclosure may be cited as anticipating or rendering obvious those claims, subject to ordinary patentability analysis (full-claim-element anticipation under § 102 and obviousness under § 103).
              </p>
              <p style={{ color: mutedHi, fontSize: 14, lineHeight: 1.7, margin: 0 }}>
                Guardian Posse, LLC, as the originator of this disclosure, preserves the <strong>one-year inventor-disclosure grace period</strong> of <strong>35 U.S.C. § 102(b)(1)(A)</strong>. Any provisional or non-provisional patent application filed by Guardian Posse, LLC within twelve (12) months of the publication date will claim priority to the filing date of that application, not to this publication. Nothing herein constitutes legal advice; readers should consult qualified patent counsel.
              </p>
            </div>
          </section>

          {/* CTA strip */}
          <div style={{ background: cardDeep, border: `1px solid ${border}`, borderRadius: 14, padding: "28px 22px", textAlign: "center", marginBottom: 32 }}>
            <h3 style={{ ...display, fontSize: 24, margin: "0 0 10px", fontWeight: 500, color: fg }}>
              The pipeline is real. The receipts are real. The math is published.
            </h3>
            <p style={{ color: mutedHi, fontSize: 14, lineHeight: 1.6, margin: "0 auto 18px", maxWidth: 620 }}>
              Inspect the gates that produce every verified output, or see the cryptographic chain that proves each one happened.
            </p>
            <div style={{ display: "flex", justifyContent: "center", flexWrap: "wrap", gap: 10 }}>
              <button
                onClick={() => nav("/math-verification")}
                style={{ padding: "12px 22px", borderRadius: 12, background: primary, color: bg, fontWeight: 700, fontSize: 14, border: "none", cursor: "pointer", display: "inline-flex", alignItems: "center", gap: 8 }}
              >
                <FileText style={{ width: 14, height: 14 }} /> See the Math Layer <ArrowRight style={{ width: 14, height: 14 }} />
              </button>
              <button
                onClick={() => nav("/audit-trail")}
                style={{ padding: "12px 22px", borderRadius: 12, background: "rgba(212,168,67,0.12)", border: `1px solid ${goldBorder}`, color: gold, fontWeight: 700, fontSize: 14, cursor: "pointer", display: "inline-flex", alignItems: "center", gap: 8 }}
              >
                <ShieldCheck style={{ width: 14, height: 14 }} /> See the Audit Chain <ArrowRight style={{ width: 14, height: 14 }} />
              </button>
            </div>
          </div>

          {/* Footer authority */}
          <div style={{ paddingTop: 22, borderTop: `1px solid ${border}`, display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: 8 }}>
            <p style={{ ...mono, fontSize: 13, color: muted, margin: 0, letterSpacing: "0.06em" }}>
              GUARDIAN POSSE, LLC · KANSAS CITY, KS
            </p>
            <p style={{ ...mono, fontSize: 13, color: muted, margin: 0, letterSpacing: "0.04em" }}>
              35 U.S.C. § 102(a)(1) · § 102(b)(1)(A) · CC0 1.0
            </p>
          </div>
        </div>
      </div>
    </>
  );
}
