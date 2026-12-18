import { Fragment } from "react";
import { useLocation } from "wouter";
import { ArrowRight, ShieldCheck } from "lucide-react";
import SiteMeta from "@/components/SiteMeta";
import { PLATFORM_URL } from "@/lib/platform";
import AiGovernanceSeal from "@/components/AiGovernanceSeal";

export default function MathVerification() {
  const [, nav] = useLocation();

  const primary = "#00c8a0";
  const primaryDim = "rgba(0,200,160,0.10)";
  const primaryBorder = "rgba(0,200,160,0.22)";
  const bg = "#080b0d";
  const card = "#0f1316";
  const cardDeep = "#0a0d10";
  const border = "rgba(255,255,255,0.07)";
  const borderHi = "rgba(255,255,255,0.14)";
  const muted = "rgba(255,255,255,0.88)";
  const mutedHi = "rgba(255,255,255,0.88)";
  const fg = "#eef2f6";
  const orange = "#f97316";
  const violet = "#a78bfa";
  const blue = "#60a5fa";
  const red = "#ef4444";
  const gold = "#d4a843";

  const agents = [
    { name: "Agent A — GPT-5",        value: 4988, cite: "NUREG-1757 Vol 2 §4.4.1",     delta: -1.13, ok: true },
    { name: "Agent B — Claude Sonnet", value: 5012, cite: "10 CFR 20.1402",              delta:  1.13, ok: true },
    { name: "Agent C — Gemini 2.5",    value: 4995, cite: "NUREG-1575 Rev 1 §6.7.1",     delta: -0.47, ok: true },
    { name: "Agent D — Grok-2",        value: 5005, cite: "10 CFR 20.1402 / NUREG-1757", delta:  0.47, ok: true },
  ];
  const consensus = 5000;
  const stdDev = 10.6;
  const cv = (stdDev / consensus * 100).toFixed(3);

  const tests = [
    {
      title: "1 · Numerical Consensus",
      sym: "μ, σ, CV",
      color: primary,
      formula: "μ = Σwᵢxᵢ / Σwᵢ      σ = √( Σwᵢ(xᵢ−μ)² / Σwᵢ )      CV = σ / μ × 100%",
      gate: "PASS  iff  CV ≤ 1.0%   AND   |xᵢ − μ| ≤ 2σ for all kept agents",
      desc: "Weighted mean across agents (uniform wᵢ = 1 by default; calibration-weighted in production). Coefficient of variation bounds the spread relative to the consensus value.",
    },
    {
      title: "2 · Outlier Rejection — Modified Z-score",
      sym: "Mᵢ",
      color: orange,
      formula: "Mᵢ = 0.6745 · (xᵢ − x̃) / MAD       MAD = median( |xᵢ − x̃| )",
      gate: "REJECT  iff  |Mᵢ| > 3.5      (Iglewicz & Hoaglin, 1993)",
      desc: "Robust to single hallucinated outliers. After rejection, the remaining agents must still satisfy Test 1 with ≥ ⌈n/2⌉ + 1 surviving votes (≥ 3-of-4 here).",
    },
    {
      title: "3 · Citation Agreement — Fleiss' κ",
      sym: "κ",
      color: violet,
      formula: "κ = ( P̄ − P̄ₑ ) / ( 1 − P̄ₑ )       P̄ = (1/N) Σ Pᵢ ,   P̄ₑ = Σ pⱼ²",
      gate: "PASS  iff  κ ≥ 0.75   (substantial-to-perfect agreement, Landis & Koch)",
      desc: "Inter-rater agreement on regulatory citation choice across n agents over k discrete labels. Treats CFR/NUREG references as categorical raters; the value is gated independently of the numerical consensus.",
    },
    {
      title: "4 · Vote Quorum",
      sym: "q",
      color: blue,
      formula: "q  =  | { i ∈ kept :  |xᵢ − μ| ≤ 2σ  ∧  citationᵢ ∈ accepted_set } |",
      gate: "PASS  iff  q ≥ ⌈3n/4⌉      (3-of-4 strict supermajority)",
      desc: "Final gate. An agent counts toward quorum only if it survives outlier rejection AND lies inside the consensus band AND cites a regulation in the accepted equivalence class.",
    },
  ];

  const pipeline = [
    { label: "Claim",        sub: "Numerical answer + cited regulation",       color: gold,    icon: "❯_" },
    { label: "n Agents",     sub: "Independently solve · independently cite",  color: primary, icon: "Σ" },
    { label: "Math Layer",   sub: "μ · σ · CV · Mᵢ · κ · quorum",              color: violet,  icon: "∫" },
    { label: "Verified Out", sub: "Value ± σ + κ + sha256(payload+parents)",   color: blue,    icon: "✓" },
  ];

  type WorkedAgent = { name: string; value: number; cite: string; delta: number; ok: boolean };
  type Worked = {
    domain: string;
    title: string;
    meta: string;
    decimals: number;
    domainFormula: string | null;
    agents: WorkedAgent[];
    consensus: { value: number; sigma: number; citation: string; cv: string };
    passLine: React.ReactNode;
    note: React.ReactNode;
  };

  const worked: Worked[] = [
    {
      domain: "Nuclear Decommissioning",
      title: "DCGL for C-14 — surface activity, dpm/100cm²",
      meta: "query #q-7f41a3 · projectId pj-marssim-04 · ts 2026-05-06T14:22:08Z",
      decimals: 0,
      domainFormula: null,
      agents,
      consensus: { value: consensus, sigma: stdDev, citation: "10 CFR 20.1402 (∩ all citations)", cv },
      passLine: (
        <>CV = 0.212% &lt; 1.0% ✓ &nbsp; max |Mᵢ| = 0.95 &lt; 3.5 ✓ &nbsp; κ = 1.00 (perfect agreement on equivalence class) ✓ &nbsp; quorum q = 4 ≥ 3 ✓ &nbsp; <span style={{ color: primary, fontWeight: 700 }}>VERIFIED.</span></>
      ),
      note: (
        <>Citation equivalence class <span style={{ color: mutedHi }}>EC-DCGL-C14</span> = { "{" } 10 CFR 20.1402, NUREG-1757 Vol 2 §4.4.1, NUREG-1575 Rev 1 §6.7.1 { "}" } — release-criterion + implementation guidance for the same regulated quantity. All 4 agents map into EC-DCGL-C14, so categorical raters agree → κ = 1.00. Statistics derived from sample SD on n=4 (σ = √(Σ(xᵢ−μ)²/(n−1)) = √(338/3) = 10.6); MAD = 8.5.</>
      ),
    },
    {
      domain: "Water & Desalination",
      title: "Specific Energy — SWRO 35 g/L · 45% recovery · isobaric PX",
      meta: "query #q-d9e2b5 · projectId pj-rodesal-01 · ts 2026-05-29T09:14:02Z",
      decimals: 2,
      domainFormula: "π = 0.00279·TDS(g/L)·T(K)     SEC = (Q_f·P_f − Q_c·P_c·η_erd) / (η_pump·Q_p)",
      agents: [
        { name: "Agent A — GPT-5",        value: 2.43, cite: "Voutchkov 2018 §7.4",      delta: -1.22, ok: true },
        { name: "Agent B — Claude Sonnet", value: 2.45, cite: "FilmTec 609-00071",        delta:  1.22, ok: true },
        { name: "Agent C — Gemini 2.5",    value: 2.44, cite: "Stover 2007 (ERD)",         delta:  0.00, ok: true },
        { name: "Agent D — Grok-2",        value: 2.44, cite: "AWWA M46 (2007)",           delta:  0.00, ok: true },
      ],
      consensus: { value: 2.44, sigma: 0.008, citation: "EC-SEC-SWRO (∩ all citations)", cv: "0.33" },
      passLine: (
        <>CV = 0.33% &lt; 1.0% ✓ &nbsp; max |Mᵢ| = 1.35 &lt; 3.5 ✓ &nbsp; κ = 1.00 (perfect agreement on equivalence class) ✓ &nbsp; quorum q = 4 ≥ 3 ✓ &nbsp; <span style={{ color: primary, fontWeight: 700 }}>VERIFIED.</span></>
      ),
      note: (
        <>Citation equivalence class <span style={{ color: mutedHi }}>EC-SEC-SWRO</span> = { "{" } Voutchkov 2018 (Desalination Engineering), DuPont FilmTec Technical Manual 609-00071, Stover 2007 (isobaric ERD), AWWA M46 { "}" } — all four resolve the same regulated quantity: kWh/m³ permeate for seawater RO with energy recovery. Feed chain: π_feed 28.6 bar, π_conc 52.0 bar, π_avg 40.3 bar + NDP 25 → P_f 65.3 bar; PX recovers Q_c·(P_f−3)·η_erd = 847 kW of 1,681 kW hydraulic; net 1,017 kW_e ÷ 416.7 m³/h permeate = 2.44 kWh/m³. σ = √(Σ(xᵢ−μ)²/(n−1)) = 0.008.</>
      ),
    },
  ];

  const renderWorked = (ex: Worked) => (
    <div key={ex.title} style={{ background: cardDeep, border: `1px solid ${border}`, borderRadius: 16, padding: 24, marginBottom: 20 }}>
      <div style={{ display: "flex", alignItems: "baseline", justifyContent: "space-between", marginBottom: 14, flexWrap: "wrap", gap: 8 }}>
        <div>
          <p style={{ fontSize: 13, fontFamily: "'JetBrains Mono', monospace", color: muted, textTransform: "uppercase", letterSpacing: "0.16em", margin: "0 0 4px" }}>Worked Example · {ex.domain}</p>
          <h2 style={{ fontFamily: "'Cormorant Garamond', serif", fontSize: 24, fontWeight: 700, margin: 0 }}>{ex.title}</h2>
        </div>
        <div style={{ fontFamily: "'JetBrains Mono', monospace", fontSize: 12.5, color: muted }}>{ex.meta}</div>
      </div>

      {ex.domainFormula && (
        <div style={{ padding: "10px 12px", background: card, border: `1px solid ${borderHi}`, borderRadius: 8, fontFamily: "'JetBrains Mono', monospace", fontSize: 13, color: fg, lineHeight: 1.7, marginBottom: 12, overflowX: "auto", whiteSpace: "nowrap" }}>
          {ex.domainFormula}
        </div>
      )}

      <div style={{ display: "grid", gridTemplateColumns: "1.6fr 1fr 1.6fr 1fr 0.8fr", padding: "10px 14px", background: "rgba(255,255,255,0.025)", border: `1px solid ${border}`, borderRadius: 10, fontSize: 13, fontFamily: "'JetBrains Mono', monospace", color: muted, textTransform: "uppercase", letterSpacing: "0.1em", marginBottom: 0 }}>
        <span>Agent</span><span style={{ textAlign: "right" }}>xᵢ</span><span>Citation</span><span style={{ textAlign: "right" }}>(xᵢ−μ)/σ</span><span style={{ textAlign: "center" }}>Kept?</span>
      </div>
      {ex.agents.map(a => (
        <div key={a.name} style={{ display: "grid", gridTemplateColumns: "1.6fr 1fr 1.6fr 1fr 0.8fr", padding: "12px 14px", borderLeft: `1px solid ${border}`, borderRight: `1px solid ${border}`, borderBottom: `1px solid ${border}`, fontSize: 13, alignItems: "center", background: card }}>
          <span style={{ color: fg, fontWeight: 600 }}>{a.name}</span>
          <span style={{ color: primary, fontFamily: "'JetBrains Mono', monospace", textAlign: "right", fontWeight: 700 }}>{a.value.toLocaleString(undefined, { minimumFractionDigits: ex.decimals, maximumFractionDigits: ex.decimals })}</span>
          <span style={{ color: mutedHi, fontFamily: "'JetBrains Mono', monospace", fontSize: 11 }}>{a.cite}</span>
          <span style={{ fontFamily: "'JetBrains Mono', monospace", textAlign: "right", color: Math.abs(a.delta) > 2 ? red : muted }}>{a.delta.toFixed(2)}σ</span>
          <span style={{ textAlign: "center", color: a.ok ? primary : red, fontWeight: 700 }}>{a.ok ? "✓" : "✗"}</span>
        </div>
      ))}

      <div style={{ display: "grid", gridTemplateColumns: "1.6fr 1fr 1.6fr 1fr 0.8fr", padding: "14px 14px", border: `1px solid ${primaryBorder}`, background: primaryDim, borderRadius: "0 0 10px 10px", marginTop: -1, fontSize: 13, alignItems: "center" }}>
        <span style={{ color: primary, fontWeight: 700, fontFamily: "'Cormorant Garamond', serif", fontSize: 16 }}>μ ± σ  →  Consensus</span>
        <span style={{ color: primary, fontFamily: "'JetBrains Mono', monospace", textAlign: "right", fontWeight: 700, fontSize: 16 }}>{ex.consensus.value.toLocaleString(undefined, { minimumFractionDigits: ex.decimals, maximumFractionDigits: ex.decimals })} ± {ex.consensus.sigma}</span>
        <span style={{ color: primary, fontFamily: "'JetBrains Mono', monospace", fontSize: 11 }}>{ex.consensus.citation}</span>
        <span style={{ color: primary, fontFamily: "'JetBrains Mono', monospace", textAlign: "right" }}>CV = {ex.consensus.cv}%</span>
        <span style={{ textAlign: "center", color: primary, fontWeight: 700 }}>4/4</span>
      </div>

      <p style={{ fontSize: 12.5, fontFamily: "'JetBrains Mono', monospace", color: muted, marginTop: 12, marginBottom: 6, letterSpacing: "0.02em" }}>
        {ex.passLine}
      </p>
      <p style={{ fontSize: 13, fontFamily: "'JetBrains Mono', monospace", color: "rgba(255,255,255,0.72)", marginTop: 0, marginBottom: 0, letterSpacing: "0.02em", lineHeight: 1.6 }}>
        {ex.note}
      </p>
    </div>
  );

  return (
    <>
      <SiteMeta
        title="Math Verification Layer — How Guardian Posse Catches Hallucinations | Kojie"
        description="The statistical math behind multi-agent verification: weighted consensus, modified Z-score outlier rejection, Fleiss' kappa citation agreement, supermajority quorum, and crypto-signed audit chain. Worked across domains — nuclear DCGL and RO desalination specific energy. The proof layer behind every Kojie calculator."
        keywords="multi-agent verification, AI hallucination prevention, modified Z-score, Fleiss kappa, statistical consensus, AI audit trail, sha256 audit chain, NUREG-1757, 10 CFR 20.1402, RO desalination specific energy, FilmTec, Voutchkov, regulatory AI verification"
        path="/math-verification"
        jsonLd={[
          {
            "@context": "https://schema.org",
            "@type": "BreadcrumbList",
            "itemListElement": [
              { "@type": "ListItem", "position": 1, "name": "Kojie Tools", "item": "https://kojie.works/kojie-tools/" },
              { "@type": "ListItem", "position": 2, "name": "Math Verification Layer", "item": "https://kojie.works/kojie-tools/math-verification" },
            ],
          },
          {
            "@context": "https://schema.org",
            "@type": "TechArticle",
            "headline": "How the Math Verification Layer Catches Hallucinations in AI",
            "description": "The four-gate statistical verification pipeline used across all Kojie and Guardian Posse calculators: numerical consensus, modified Z-score outlier rejection, Fleiss' kappa citation agreement, and supermajority quorum — with crypto-signed audit chain.",
            "author": { "@type": "Organization", "name": "Guardian Posse, LLC" },
          },
        ]}
      />

      <div style={{ background: bg, minHeight: "100vh", fontFamily: "'Raleway', system-ui, sans-serif", color: fg, position: "relative", overflow: "hidden" }}>
        <link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Cormorant+Garamond:wght@400;600;700&family=Raleway:wght@400;500;600;700&family=JetBrains+Mono:wght@400;500;700&display=swap" />

        {/* Top accent */}
        <div style={{ height: 3, background: `linear-gradient(90deg, transparent 0%, ${primary} 30%, ${gold} 70%, transparent 100%)` }} />

        {/* Glow */}
        <div style={{ position: "absolute", top: -100, left: "30%", width: 700, height: 380, background: "radial-gradient(ellipse, rgba(0,200,160,0.07) 0%, transparent 65%)", pointerEvents: "none" }} />
        <div style={{ position: "absolute", top: 80, right: -120, width: 600, height: 400, background: "radial-gradient(ellipse, rgba(212,168,67,0.07) 0%, transparent 65%)", pointerEvents: "none" }} />

        <div style={{ maxWidth: 1240, margin: "0 auto", padding: "44px 24px 64px", position: "relative" }}>

          {/* GP Brand Hero */}
          <style>{`@keyframes gp-pulse{0%,100%{opacity:1;transform:scale(1)}50%{opacity:.45;transform:scale(.85)}}`}</style>
          <div style={{ textAlign: "center", marginBottom: 36 }}>
            <img
              src={`${import.meta.env.BASE_URL}guardian-posse-logo.png`}
              alt="Guardian Posse"
              style={{ height: 84, width: 84, objectFit: "contain", marginBottom: 20, filter: "drop-shadow(0 0 20px rgba(0,200,160,0.32))" }}
            />
            <div style={{ marginBottom: 6, fontSize: 11, fontFamily: "'JetBrains Mono', monospace", color: "rgba(255,255,255,0.45)", letterSpacing: "0.22em", textTransform: "uppercase" }}>
              CRITICAL INFRASTRUCTURE AI GOVERNANCE
            </div>
            <div style={{ display: "inline-flex", alignItems: "center", gap: 8, padding: "6px 18px", borderRadius: 999, background: primaryDim, border: `1px solid ${primaryBorder}`, fontSize: 11.5, fontFamily: "'JetBrains Mono', monospace", color: primary, letterSpacing: "0.14em", fontWeight: 700, marginBottom: 24 }}>
              <span style={{ width: 7, height: 7, borderRadius: "50%", background: primary, boxShadow: `0 0 8px ${primary}`, animation: "gp-pulse 1.6s ease-in-out infinite" }} />
              VERIFIED AI · MATH LAYER · v1.0
            </div>
            <h1 style={{ fontFamily: "'Cormorant Garamond', serif", fontSize: "clamp(44px, 7vw, 72px)", fontWeight: 700, lineHeight: 1.0, margin: "0 0 16px", letterSpacing: "-0.02em" }}>
              How Our Math <em style={{ color: primary }}>Catches</em><br />Hallucinations.
            </h1>
            <p style={{ fontSize: 15, color: muted, maxWidth: 640, margin: "0 auto", lineHeight: 1.65, letterSpacing: "0.02em" }}>
              Four independent agents · Statistical consensus · Citation agreement · Crypto-signed audit chain
            </p>
          </div>

          {/* Pipeline */}
          <div style={{ display: "grid", gridTemplateColumns: "1fr auto 1fr auto 1fr auto 1fr", alignItems: "stretch", gap: 0, marginTop: 36, marginBottom: 40 }}>
            {pipeline.map((step, i, arr) => (
              <Fragment key={step.label}>
                <div style={{ padding: "18px 16px", background: card, border: `1px solid ${border}`, borderRadius: 14, textAlign: "center", display: "flex", flexDirection: "column", justifyContent: "center" }}>
                  <div style={{ fontFamily: "'JetBrains Mono', monospace", fontSize: 22, color: step.color, fontWeight: 700, marginBottom: 6 }}>{step.icon}</div>
                  <p style={{ fontSize: 15, fontWeight: 700, color: fg, margin: "0 0 4px", fontFamily: "'Cormorant Garamond', serif" }}>{step.label}</p>
                  <p style={{ fontSize: 13, fontFamily: "'JetBrains Mono', monospace", color: muted, margin: 0, letterSpacing: "0.03em", lineHeight: 1.4 }}>{step.sub}</p>
                </div>
                {i < arr.length - 1 && (
                  <div style={{ display: "flex", alignItems: "center", justifyContent: "center", padding: "0 6px", color: "rgba(255,255,255,0.7)", fontSize: 22, fontWeight: 300 }}>→</div>
                )}
              </Fragment>
            ))}
          </div>

          {/* Worked examples — one per regulated domain */}
          <div style={{ display: "flex", alignItems: "center", gap: 12, marginBottom: 18 }}>
            <div style={{ height: 1, flex: 1, background: border }} />
            <p style={{ fontSize: 13, fontFamily: "'JetBrains Mono', monospace", color: muted, textTransform: "uppercase", letterSpacing: "0.18em", margin: 0 }}>Worked examples · same gates, every domain</p>
            <div style={{ height: 1, flex: 1, background: border }} />
          </div>
          <div style={{ marginBottom: 36 }}>
            {worked.map(renderWorked)}
          </div>

          {/* The four tests */}
          <div style={{ display: "flex", alignItems: "center", gap: 12, marginBottom: 18 }}>
            <div style={{ height: 1, flex: 1, background: border }} />
            <p style={{ fontSize: 13, fontFamily: "'JetBrains Mono', monospace", color: muted, textTransform: "uppercase", letterSpacing: "0.18em", margin: 0 }}>The four gates · all must pass</p>
            <div style={{ height: 1, flex: 1, background: border }} />
          </div>

          <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(min(100%, 420px), 1fr))", gap: 14, marginBottom: 36 }}>
            {tests.map(t => (
              <div key={t.title} style={{ padding: "20px 22px", background: card, border: `1px solid ${border}`, borderRadius: 14 }}>
                <div style={{ display: "flex", alignItems: "baseline", justifyContent: "space-between", marginBottom: 10 }}>
                  <h3 style={{ fontSize: 14, fontWeight: 700, color: fg, margin: 0, fontFamily: "'Cormorant Garamond', serif" }}>{t.title}</h3>
                  <span style={{ fontFamily: "'JetBrains Mono', monospace", fontSize: 13, color: t.color, fontWeight: 700 }}>{t.sym}</span>
                </div>
                <div style={{ padding: "10px 12px", background: cardDeep, border: `1px solid ${borderHi}`, borderRadius: 8, fontFamily: "'JetBrains Mono', monospace", fontSize: 13, color: fg, lineHeight: 1.7, marginBottom: 8, overflowX: "auto", whiteSpace: "nowrap" }}>
                  {t.formula}
                </div>
                <p style={{ margin: "0 0 8px", fontFamily: "'JetBrains Mono', monospace", fontSize: 12.5, color: t.color, letterSpacing: "0.02em" }}>
                  {t.gate}
                </p>
                <p style={{ margin: 0, fontSize: 13, color: muted, lineHeight: 1.55 }}>
                  {t.desc}
                </p>
              </div>
            ))}
          </div>

          {/* Output / failures */}
          <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(min(100%, 380px), 1fr))", gap: 14, marginBottom: 40 }}>
            <div style={{ padding: "20px 22px", background: card, border: `1px solid ${primaryBorder}`, borderRadius: 14 }}>
              <p style={{ fontSize: 13, fontFamily: "'JetBrains Mono', monospace", color: muted, textTransform: "uppercase", letterSpacing: "0.16em", margin: "0 0 8px" }}>Output payload (JSON, sha256-chained)</p>
              <pre style={{ margin: 0, fontFamily: "'JetBrains Mono', monospace", fontSize: 12.5, color: fg, lineHeight: 1.65, whiteSpace: "pre-wrap", wordBreak: "break-word" }}>
{`{
  "queryId":   "q-7f41a3",
  "claim":     "DCGL_C14_surface",
  "value":     5000,
  "unit":      "dpm/100cm²",
  "sigma":     10.6,
  "cv":        0.00212,
  "kappa":     1.00,
  "quorum":    "4/4",
  "citations": ["10 CFR 20.1402"],
  "verdict":   "VERIFIED",
  "agents":    ["gpt-6.1-sol","claude-opus-4","gemini-2.5-flash","grok-4.3"],
  "parent":    "sha256:b1c8…e09f",
  "hash":      "sha256:7a2d…44b1"
}`}
              </pre>
            </div>

            <div style={{ padding: "20px 22px", background: card, border: `1px solid ${border}`, borderRadius: 14, display: "flex", flexDirection: "column", justifyContent: "space-between" }}>
              <div>
                <p style={{ fontSize: 13, fontFamily: "'JetBrains Mono', monospace", color: muted, textTransform: "uppercase", letterSpacing: "0.16em", margin: "0 0 12px" }}>Failure modes — caught & rejected</p>
                <ul style={{ margin: 0, padding: 0, listStyle: "none", fontSize: 13, color: mutedHi, lineHeight: 1.7 }}>
                  <li><span style={{ color: red, fontFamily: "'JetBrains Mono', monospace", marginRight: 6 }}>✗</span> Single hallucinated value (modified-Z &gt; 3.5)</li>
                  <li><span style={{ color: red, fontFamily: "'JetBrains Mono', monospace", marginRight: 6 }}>✗</span> Spread too wide (CV &gt; 1.0%)</li>
                  <li><span style={{ color: red, fontFamily: "'JetBrains Mono', monospace", marginRight: 6 }}>✗</span> Citation disagreement (κ &lt; 0.75)</li>
                  <li><span style={{ color: red, fontFamily: "'JetBrains Mono', monospace", marginRight: 6 }}>✗</span> Lost quorum after outlier rejection (&lt; 3-of-4)</li>
                  <li><span style={{ color: red, fontFamily: "'JetBrains Mono', monospace", marginRight: 6 }}>✗</span> Broken hash chain (parent ≠ stored.hash)</li>
                </ul>
              </div>
              <p style={{ marginTop: 14, fontSize: 12.5, color: muted, fontFamily: "'JetBrains Mono', monospace", letterSpacing: "0.02em", lineHeight: 1.55 }}>
                On any failure → output <span style={{ color: red, fontWeight: 700 }}>UNVERIFIED</span>, surface the dissenting agents, halt downstream automation. No silent fallback.
              </p>
            </div>
          </div>

          {/* AI Governance Seal — telemetry + HMAC receipt */}
          <div style={{ marginBottom: 28 }}>
            <p style={{ fontSize: 11, fontFamily: "'JetBrains Mono', monospace", color: "rgba(255,255,255,0.35)", textTransform: "uppercase", letterSpacing: "0.18em", margin: "0 0 12px" }}>
              Telemetry &amp; Security Seal · FAM-AG2
            </p>
            <AiGovernanceSeal receiptTag="AG-SEAL-CR" context="kojie.works · AI governance gate config v1.0" />
          </div>

          {/* CTA — try it / Guardian Posse */}
          <div style={{ background: card, border: `1px solid ${primaryBorder}`, borderRadius: 16, padding: "28px 28px", marginBottom: 28, textAlign: "center" }}>
            <div style={{ display: "inline-flex", alignItems: "center", justifyContent: "center", width: 44, height: 44, borderRadius: 12, background: primaryDim, border: `1px solid ${primaryBorder}`, marginBottom: 14 }}>
              <ShieldCheck style={{ width: 22, height: 22, color: primary }} />
            </div>
            <h2 style={{ fontFamily: "'Cormorant Garamond', serif", fontSize: 26, fontWeight: 700, margin: "0 0 8px", color: fg }}>
              See the layer in action.
            </h2>
            <p style={{ color: mutedHi, maxWidth: 580, margin: "0 auto 18px", fontSize: 14, lineHeight: 1.6 }}>
              Every calculator is gated by this math. Try a regulated calculation — DCGL surface activity per 10 CFR 20.1402 — and watch the four-agent verdict run live.
            </p>
            <div style={{ display: "flex", justifyContent: "center", flexWrap: "wrap", gap: 10 }}>
              <button
                onClick={() => nav("/dcgl-calculator")}
                style={{ padding: "12px 22px", borderRadius: 12, background: primary, color: bg, fontWeight: 700, fontSize: 14, border: "none", cursor: "pointer", display: "inline-flex", alignItems: "center", gap: 8 }}
              >
                ⚛ Try the DCGL Calculator <ArrowRight style={{ width: 14, height: 14 }} />
              </button>
              <button
                onClick={() => nav("/audit-trail")}
                style={{ padding: "12px 22px", borderRadius: 12, background: "transparent", color: gold, fontWeight: 700, fontSize: 14, border: `1px solid ${gold}`, cursor: "pointer", display: "inline-flex", alignItems: "center", gap: 8 }}
              >
                ◆ See the Audit Chain <ArrowRight style={{ width: 14, height: 14 }} />
              </button>
              <a
                href={PLATFORM_URL}
                style={{ padding: "12px 22px", borderRadius: 12, background: "rgba(255,255,255,0.04)", border: `1px solid ${border}`, color: fg, fontWeight: 600, fontSize: 14, textDecoration: "none", display: "inline-flex", alignItems: "center", gap: 8 }}
              >
                Guardian Posse Platform <ArrowRight style={{ width: 14, height: 14 }} />
              </a>
            </div>
          </div>

          {/* Authority footer */}
          <div style={{ textAlign: "center", paddingTop: 24, borderTop: `1px solid ${border}` }}>
            <p style={{ fontSize: 12.5, color: "rgba(255,255,255,0.78)", fontFamily: "'JetBrains Mono', monospace", margin: 0, letterSpacing: "0.04em" }}>
              GUARDIAN POSSE · Math Layer v1.0 · Iglewicz &amp; Hoaglin (1993) · Fleiss (1971) · Landis &amp; Koch (1977) · FilmTec 609-00071 · Voutchkov (2018) · Russellville, AR 72802
            </p>
          </div>
        </div>
      </div>
    </>
  );
}
