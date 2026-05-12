import { useLocation } from "wouter";
import { Shield, CheckCircle2, Layers, BarChart2, Calculator, FileText, Zap, Users, BookOpen, Activity } from "lucide-react";
import SiteMeta from "@/components/SiteMeta";
import { PLATFORM_URL } from "@/lib/platform";

const features = [
  { icon: <Layers className="w-5 h-5" />, title: "Survey Unit Management", desc: "Track Class 1, 2, and 3 survey units across multiple floors and areas. Assign isotopes, methods, and measurement data to each unit with audit trail." },
  { icon: <BarChart2 className="w-5 h-5" />, title: "Automated WRS Testing", desc: "Run Wilcoxon Rank Sum tests automatically as measurements are entered. Instant pass/fail against site-specific DCGL_W and background data." },
  { icon: <Calculator className="w-5 h-5" />, title: "DCGL Management", desc: "Store and manage DCGL_W and DCGL_EMC values for each isotope and survey unit class. C-14 (5,000 dpm/100cm²) and H-3 (15,000 dpm/100cm²) pre-configured." },
  { icon: <FileText className="w-5 h-5" />, title: "NRC-Ready Reporting", desc: "Generate Final Status Survey reports formatted for NRC and Agreement State submission. Includes statistical tables, survey unit maps, and ALARA demonstration." },
  { icon: <Zap className="w-5 h-5" />, title: "4-Agent AI Consensus", desc: "Every critical determination reviewed by SecuritySentinel (Grok), AiOracle (GPT-4o), DataWizard (Gemini), and ComplianceChief (Claude). Four models must agree." },
  { icon: <Shield className="w-5 h-5" />, title: "KDHE & NRC Compliance", desc: "Built for both NRC direct licenses and Agreement State (KDHE K.A.R. 28-35) jurisdictions. Kansas-specific regulatory guidance built in." },
];

const steps = [
  { n: "01", title: "Survey Design", desc: "Define survey units by area class (1/2/3), floor, and isotope. MARSSIM minimum sample sizes are calculated automatically based on α and β error requirements." },
  { n: "02", title: "Data Collection", desc: "Enter measurements from direct scan, smear surveys, or LSC analysis. The system validates method-isotope compatibility (e.g., flags H-3 non-LSC attempts)." },
  { n: "03", title: "Statistical Analysis", desc: "WRS and Sign tests run automatically. Background reference data from designated reference areas is used to compute critical values." },
  { n: "04", title: "AI Verification", desc: "4-agent consensus reviews each survey unit determination. Any disagreement between AI agents triggers a Sovereign 144 override review." },
  { n: "05", title: "FSS Report Generation", desc: "Generate the complete Final Status Survey report in PDF format, ready for NRC license termination submission under 10 CFR 20.1402." },
];

export default function MarsSimLanding() {
  const [, setLoc] = useLocation();

  return (
    <>
      <SiteMeta
        title="MARSSIM • ALARA • NRC Compliance Software — Kojie | Nuclear Decommissioning"
        description="The only purpose-built MARSSIM Final Status Survey, ALARA dose optimization, and NRC compliance platform. Every calculation traces directly to the regulation it satisfies — 10 CFR 20.1101 ALARA, 10 CFR 20.1402 unrestricted release, NUREG-1575 statistics, and 10 CFR 61.55 waste classification. 4-agent AI consensus on every determination."
        keywords="MARSSIM software, ALARA software, NRC compliance software, 10 CFR 20.1101, 10 CFR 20.1402, 10 CFR 61.55, NUREG-1575, MARSSIM final status survey software, nuclear decommissioning software, FSS survey management, NRC license termination software, MARSSIM WRS test automation, ALARA dose optimization, KDHE nuclear decommissioning"
        canonical="https://kojie.works/kojie-tools/marssim-software"
        jsonLd={[
          {
            "@context": "https://schema.org",
            "@type": "BreadcrumbList",
            "itemListElement": [
              { "@type": "ListItem", "position": 1, "name": "Kojie Tools", "item": "https://kojie.works/kojie-tools/" },
              { "@type": "ListItem", "position": 2, "name": "MARSSIM Software", "item": "https://kojie.works/kojie-tools/marssim-software" }
            ]
          },
          {
            "@context": "https://schema.org",
            "@type": "FAQPage",
            "mainEntity": [
              {
                "@type": "Question",
                "name": "What software is used for MARSSIM Final Status Surveys?",
                "acceptedAnswer": { "@type": "Answer", "text": "Most facilities currently manage MARSSIM Final Status Surveys using Microsoft Excel spreadsheets — a fragmented, error-prone approach. Kojie.works is the only purpose-built MARSSIM FSS management platform, providing survey unit tracking, automated Wilcoxon Rank Sum (WRS) and Sign Test calculations, DCGL comparison, photo documentation, and NRC-ready FSS report generation. It is designed specifically for nuclear decommissioning projects requiring NRC licence termination under 10 CFR 20.1402." }
              },
              {
                "@type": "Question",
                "name": "How many survey units are required for a MARSSIM Final Status Survey?",
                "acceptedAnswer": { "@type": "Answer", "text": "The number of survey units depends on the facility footprint, contamination history, and classification. Each survey unit is classified as Class 1 (highest contamination potential), Class 2, or Class 3. MARSSIM (NUREG-1575 Rev.1) recommends survey units of approximately 100–1,000 m² for most indoor areas. A 32,600 sqft (3,030 m²) 4-level research laboratory like Smith-East Lab at KUMC typically requires 10–20 survey units depending on contamination extent and room geometry." }
              },
              {
                "@type": "Question",
                "name": "What does an NRC FSS report contain?",
                "acceptedAnswer": { "@type": "Answer", "text": "An NRC Final Status Survey (FSS) report must include: facility description and decommissioning history, survey unit classification rationale, background reference area characterisation, survey design and sample sizes (with N_min justification), all measurement data with instrument MDC verification, WRS or Sign Test results for each survey unit, Elevated Measurement Comparison (EMC) results, and ALARA dose assessment. The report must demonstrate that all residual contamination is below the applicable DCGLs per 10 CFR 20.1402." }
              }
            ]
          }
        ]}
      />
      <div className="max-w-5xl mx-auto px-4 sm:px-6 py-16 space-y-24">

        {/* Hero */}
        <section className="text-center space-y-6 relative">
          <div className="absolute inset-0 -top-20 bg-primary/5 rounded-full blur-[120px] pointer-events-none" />
          <div className="relative">
            <div className="inline-flex flex-wrap items-center justify-center gap-2 px-4 py-1.5 rounded-full bg-primary/10 border border-primary/20 text-primary text-xs font-mono uppercase tracking-widest mb-6">
              <Shield className="w-3 h-3" />
              <span>MARSSIM</span>
              <span className="text-primary/40">·</span>
              <span style={{ color: "#d4a843" }}>ALARA</span>
              <span className="text-primary/40">·</span>
              <span style={{ color: "#a78bfa" }}>NRC Compliance</span>
            </div>
            <h1 className="text-4xl sm:text-6xl font-display font-bold text-foreground leading-tight">
              MARSSIM, ALARA &amp;<br />
              <span className="text-primary">NRC Compliance</span><br />
              Software
            </h1>
            <p className="mt-6 text-lg text-muted-foreground max-w-2xl mx-auto leading-relaxed">
              Kojie is the world's first AI-powered platform purpose-built for nuclear decommissioning — unifying MARSSIM Final Status Survey management, ALARA dose optimization, and a calculator suite where every result traces directly to the NRC regulation it satisfies. No spreadsheets. No manual WRS. No guesswork.
            </p>
            <p className="mt-3 text-[11px] font-mono uppercase tracking-[0.2em] text-muted-foreground/70">
              Verified AI Systems · Powered by Guardian Posse
            </p>
            <div className="flex flex-wrap justify-center gap-4 mt-8">
              <a
                href={PLATFORM_URL}
                className="px-6 py-3 rounded-xl bg-primary text-primary-foreground font-bold hover:opacity-90 transition-opacity"
              >
                Access Kojie Platform →
              </a>
              <button
                onClick={() => setLoc("/dcgl-calculator")}
                className="px-6 py-3 rounded-xl border border-border text-foreground hover:border-primary/50 transition-colors flex items-center gap-2"
              >
                <Calculator className="w-4 h-4" /> Free DCGL Calculator
              </button>
            </div>
          </div>
        </section>

        {/* The problem */}
        <section className="grid md:grid-cols-2 gap-10 items-center">
          <div className="space-y-5">
            <h2 className="text-2xl font-display font-bold text-foreground">The Nuclear D&D Software Problem</h2>
            <div className="space-y-3 prose-custom">
              <p>There are approximately <strong>4,000 active NRC material licenses</strong> in the United States. Every single one will eventually need to be terminated. The process requires a MARSSIM-compliant Final Status Survey — and until now, every facility was managing it with <strong>Excel spreadsheets and Word documents</strong>.</p>
              <p>The consequences: missed survey units, incorrect WRS calculations, incomplete documentation, and NRC license termination delays that cost facilities <strong>thousands of dollars per day</strong> in ongoing license maintenance fees.</p>
              <p>Kojie was built to solve this. Purpose-built for MARSSIM. AI-verified. Regulatory-grade.</p>
            </div>
          </div>
          <div className="space-y-3">
            {[
              { old: "Excel WRS calculations (error-prone)", new: "Automated WRS test with tie correction" },
              { old: "Manual DCGL lookups from NUREG tables", new: "Pre-loaded DCGLs, site-specific management" },
              { old: "Word document FSS reports", new: "One-click NRC-ready PDF generation" },
              { old: "H-3 scan method errors", new: "Real-time method/isotope validation" },
              { old: "Single reviewer sign-off", new: "4-agent AI consensus verification" },
            ].map(row => (
              <div key={row.old} className="flex gap-3 p-3 bg-card border border-border rounded-xl text-sm">
                <div className="flex-1">
                  <span className="text-red-400 text-xs">❌ Old way: </span>
                  <span className="text-muted-foreground">{row.old}</span>
                </div>
                <div className="flex-1">
                  <span className="text-primary text-xs">✓ Kojie: </span>
                  <span className="text-foreground">{row.new}</span>
                </div>
              </div>
            ))}
          </div>
        </section>

        {/* Features */}
        <section className="space-y-8">
          <div className="text-center">
            <h2 className="text-2xl font-display font-bold text-foreground">Platform Features</h2>
            <p className="text-muted-foreground mt-2">Everything a Radiation Protection Surveyor needs in one place</p>
          </div>
          <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-5">
            {features.map(f => (
              <div key={f.title} className="p-5 bg-card border border-border rounded-2xl hover:border-primary/30 transition-colors space-y-3">
                <div className="w-10 h-10 rounded-xl bg-primary/10 flex items-center justify-center text-primary">{f.icon}</div>
                <h3 className="font-bold text-foreground">{f.title}</h3>
                <p className="text-sm text-muted-foreground leading-relaxed">{f.desc}</p>
              </div>
            ))}
          </div>
        </section>

        {/* How it works */}
        <section className="space-y-8">
          <div className="text-center">
            <h2 className="text-2xl font-display font-bold text-foreground">MARSSIM Workflow</h2>
            <p className="text-muted-foreground mt-2">From survey design to NRC license termination</p>
          </div>
          <div className="space-y-4">
            {steps.map((s, i) => (
              <div key={s.n} className="flex gap-5 p-5 bg-card border border-border rounded-2xl">
                <div className="text-3xl font-display font-bold text-primary/20 shrink-0 tabular-nums leading-none pt-1">{s.n}</div>
                <div>
                  <h3 className="font-bold text-foreground">{s.title}</h3>
                  <p className="text-sm text-muted-foreground mt-1 leading-relaxed">{s.desc}</p>
                </div>
              </div>
            ))}
          </div>
        </section>

        {/* Regulation → Calculator mapping */}
        <section className="space-y-8">
          <div className="text-center space-y-2">
            <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full border text-[10px] font-mono uppercase tracking-widest"
                 style={{ borderColor: "#a78bfa55", color: "#a78bfa", background: "#a78bfa11" }}>
              <BookOpen className="w-3 h-3" /> Regulatory Traceability Matrix
            </div>
            <h2 className="text-2xl font-display font-bold text-foreground">How Our Calculations Map to NRC Regulations</h2>
            <p className="text-muted-foreground mt-2 max-w-2xl mx-auto">Every Kojie tool is anchored to the specific federal rule, NUREG, or consensus standard it satisfies — so an NRC reviewer (or your QA auditor) can trace any number on the page back to its source of authority.</p>
          </div>

          {/* ALARA pillar */}
          <div className="rounded-2xl border p-5 sm:p-6 space-y-4"
               style={{ borderColor: "#d4a84355", background: "linear-gradient(135deg, #d4a84308 0%, #0f1316 60%)" }}>
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-xl flex items-center justify-center"
                   style={{ background: "#d4a84322", color: "#d4a843" }}>
                <Activity className="w-5 h-5" />
              </div>
              <div>
                <h3 className="font-display font-bold text-foreground text-lg">ALARA — Dose Optimization</h3>
                <p className="text-xs text-muted-foreground font-mono">10 CFR 20.1101(b) · 10 CFR 835.101 (DOE) · ICRP 103</p>
              </div>
            </div>
            <p className="text-sm text-muted-foreground leading-relaxed">
              ALARA is not a number — it is a documented <em>process</em> of justifying that exposures were kept as low as reasonably achievable, considering the state of technology, economics, and benefit. Kojie operationalizes that process: every ALARA decision becomes a record with cost, dose savings, and the regulation cited.
            </p>
            <div className="grid sm:grid-cols-2 gap-3 pt-1">
              {[
                { tool: "ALARA Calculator", path: "/alara-calculator", reg: "10 CFR 20.1201 · 20.1208 · 20.1301", what: "Worker (5 rem/yr), embryo/fetus (500 mrem gestation), and public (100 mrem/yr) TEDE projection with cost-per-mrem-averted." },
                { tool: "Dose Rate Stay-Time", path: "/dose-rate-stay-time", reg: "10 CFR 20.1201 · NUREG-1736", what: "Inverse-square stay-time and shielding planning so a job stays under the daily/quarterly limit before workers ever enter the area." },
                { tool: "Lead-on-Pipe Calculator", path: "/lead-on-pipe-calculator", reg: "10 CFR 20.1101(b) · MSS SP-58/69/127", what: "Engineering-control ALARA: shielding mass, dose-reduction factor, and the resulting MSS SP-58 hanger schedule (with seismic bracing flag) so structural support is designed alongside dose reduction." },
                { tool: "MARSSIM Scan Planner", path: "/scan-planner", reg: "NUREG-1575 §6.4 · ALARA scan coverage", what: "Determines scan MDC and required coverage % so survey effort is matched to the contamination potential of each survey unit class." },
              ].map(r => (
                <button
                  key={r.tool}
                  onClick={() => setLoc(r.path)}
                  className="text-left p-4 rounded-xl border bg-background/40 hover:bg-background/60 transition-colors space-y-1.5"
                  style={{ borderColor: "#d4a84333" }}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-bold text-sm text-foreground">{r.tool}</span>
                    <span className="text-[9px] font-mono uppercase" style={{ color: "#d4a843" }}>Open →</span>
                  </div>
                  <p className="text-[10px] font-mono" style={{ color: "#d4a843cc" }}>{r.reg}</p>
                  <p className="text-xs text-muted-foreground leading-snug">{r.what}</p>
                </button>
              ))}
            </div>
          </div>

          {/* NRC license-termination pillar */}
          <div className="rounded-2xl border p-5 sm:p-6 space-y-4"
               style={{ borderColor: "#00c8a055", background: "linear-gradient(135deg, #00c8a008 0%, #0f1316 60%)" }}>
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-xl bg-primary/15 flex items-center justify-center text-primary">
                <Shield className="w-5 h-5" />
              </div>
              <div>
                <h3 className="font-display font-bold text-foreground text-lg">NRC License Termination — MARSSIM FSS</h3>
                <p className="text-xs text-muted-foreground font-mono">10 CFR 20 Subpart E · NUREG-1575 (MARSSIM) · NUREG-1757</p>
              </div>
            </div>
            <p className="text-sm text-muted-foreground leading-relaxed">
              The endgame of every D&amp;D project is an NRC (or Agreement-State) finding that residual radioactivity meets the unrestricted-use criterion of 25 mrem/yr TEDE plus ALARA. Kojie produces the statistical evidence and the report that demonstrates it.
            </p>
            <div className="grid sm:grid-cols-2 gap-3 pt-1">
              {[
                { tool: "DCGL Calculator", path: "/dcgl-calculator", reg: "10 CFR 20.1402 · NUREG-1757 Vol 2", what: "Derived Concentration Guideline Levels (DCGL_W and DCGL_EMC) for the 25 mrem/yr unrestricted-release dose criterion, per isotope and exposure scenario." },
                { tool: "WRS Test Calculator", path: "/wrs-calculator", reg: "NUREG-1575 §8.4 (MARSSIM)", what: "Wilcoxon Rank-Sum nonparametric test with tie correction — the MARSSIM-mandated comparison of survey-unit data against background reference areas." },
                { tool: "Sign Test Calculator", path: "/sign-test-calculator", reg: "NUREG-1575 §8.3", what: "Sign-test path used when a contaminant is not present in background, with α/β power requirements driving N_min." },
                { tool: "Sample Size Calculator", path: "/sample-size-calculator", reg: "NUREG-1575 §5.5.2", what: "Computes the minimum statistically defensible sample size given σ, Δ/σ, α=0.05, β=0.05 — the number reviewers look for first." },
                { tool: "MDA Calculator", path: "/mda-calculator", reg: "NUREG-1507 · ANSI N42.23", what: "Minimum Detectable Activity per Currie/ISO-11929 so each instrument is demonstrated capable of meeting the DCGL_W before deployment." },
                { tool: "Smear / Removable Activity", path: "/smear-analysis-calculator", reg: "10 CFR 20.1501 · ANSI N13.12 · ISO 7503", what: "Removable surface contamination with collection-efficiency correction, mapped to 10 CFR 20 App. D release limits." },
              ].map(r => (
                <button
                  key={r.tool}
                  onClick={() => setLoc(r.path)}
                  className="text-left p-4 rounded-xl border bg-background/40 hover:bg-background/60 transition-colors space-y-1.5 border-primary/20"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-bold text-sm text-foreground">{r.tool}</span>
                    <span className="text-[9px] font-mono uppercase text-primary">Open →</span>
                  </div>
                  <p className="text-[10px] font-mono text-primary/80">{r.reg}</p>
                  <p className="text-xs text-muted-foreground leading-snug">{r.what}</p>
                </button>
              ))}
            </div>
          </div>

          {/* Waste / characterization pillar */}
          <div className="rounded-2xl border p-5 sm:p-6 space-y-4"
               style={{ borderColor: "#a78bfa55", background: "linear-gradient(135deg, #a78bfa08 0%, #0f1316 60%)" }}>
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-xl flex items-center justify-center"
                   style={{ background: "#a78bfa22", color: "#a78bfa" }}>
                <Layers className="w-5 h-5" />
              </div>
              <div>
                <h3 className="font-display font-bold text-foreground text-lg">Waste Characterization &amp; Disposal</h3>
                <p className="text-xs text-muted-foreground font-mono">10 CFR 61.55–.56 · 10 CFR 20 App. B · DOE M 435.1-1</p>
              </div>
            </div>
            <p className="text-sm text-muted-foreground leading-relaxed">
              Once survey data leaves the field, the next regulatory question is always: <em>what waste class is this and where can it ship?</em> Kojie connects characterization data straight to the disposal classification rule.
            </p>
            <div className="grid sm:grid-cols-2 gap-3 pt-1">
              {[
                { tool: "NDA Report Builder", path: "/nda-report", reg: "ASTM C1133 · NUREG/CR-5550", what: "Container-level non-destructive assay rollup — gamma spec / passive-active neutron — that auto-prefills the Waste Class calculator." },
                { tool: "Waste Class Calculator", path: "/waste-classification", reg: "10 CFR 61.55 · 10 CFR 61.56", what: "Class A / B / C / GTCC determination from sum-of-fractions of Tables 1 & 2; pulls isotope inventory directly from the NDA Report bridge." },
                { tool: "DCGL → Volume Estimator", path: "/decom-cost-estimate", reg: "DOE M 435.1-1 · NUREG/BR-0204", what: "Projects waste volume and disposal cost using the DCGL_W and characterization data." },
              ].map(r => (
                <button
                  key={r.tool}
                  onClick={() => setLoc(r.path)}
                  className="text-left p-4 rounded-xl border bg-background/40 hover:bg-background/60 transition-colors space-y-1.5"
                  style={{ borderColor: "#a78bfa33" }}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-bold text-sm text-foreground">{r.tool}</span>
                    <span className="text-[9px] font-mono uppercase" style={{ color: "#a78bfa" }}>Open →</span>
                  </div>
                  <p className="text-[10px] font-mono" style={{ color: "#a78bfacc" }}>{r.reg}</p>
                  <p className="text-xs text-muted-foreground leading-snug">{r.what}</p>
                </button>
              ))}
            </div>
          </div>

          <div className="text-center pt-2">
            <p className="text-[11px] font-mono uppercase tracking-widest text-muted-foreground/70">
              Every result is reviewed by the 4-agent AI consensus · Sovereign 144 escalation on disagreement
            </p>
          </div>
        </section>

        {/* Use case: KUMC */}
        <section className="p-8 bg-card border border-border rounded-2xl space-y-4">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-secondary/10 flex items-center justify-center text-secondary">
              <Users className="w-5 h-5" />
            </div>
            <div>
              <h2 className="font-display font-bold text-foreground">Case Study: University Medical Research Lab</h2>
              <p className="text-xs text-muted-foreground font-mono">32,600 sqft · 4 Floors · C-14 & H-3 · $326,000 Contract</p>
            </div>
          </div>
          <div className="prose-custom space-y-3">
            <p>A major university medical center engaged Collins Federal Services for the decommissioning of a 32,600 sq ft research laboratory with 40+ years of C-14 and H-3 (tritium) usage history. Two legacy hot rooms (Rooms 3017 and 2007) required Class 1 survey treatment per MARSSIM.</p>
            <p>Using Kojie, the survey team managed all MARSSIM survey units across 4 floors, with H-3 measurements restricted to LSC-only (validated by the platform's method gating), and automated WRS tests against background reference areas. The AI-verified FSS report was generated in PDF format for KDHE and NRC submission.</p>
            <div className="grid sm:grid-cols-3 gap-4 pt-2">
              {[
                { v: "C-14", l: "DCGL_W = 5,000 dpm/100cm²" },
                { v: "H-3", l: "DCGL_W = 15,000 dpm/100cm²" },
                { v: "4 Agents", l: "AI consensus on every determination" },
              ].map(s => (
                <div key={s.v} className="text-center p-3 bg-background/40 rounded-xl">
                  <p className="text-lg font-mono font-bold text-primary">{s.v}</p>
                  <p className="text-[10px] text-muted-foreground mt-0.5">{s.l}</p>
                </div>
              ))}
            </div>
          </div>
        </section>

        {/* Recommended Reading */}
        <section className="space-y-6">
          <div className="text-center">
            <h2 className="text-2xl font-display font-bold text-foreground">Before Your Next Survey</h2>
            <p className="text-muted-foreground mt-2">The technical guides every RPS professional should read first</p>
          </div>
          <div className="grid sm:grid-cols-3 gap-5">
            {[
              { title: "Elevated Measurement Comparison (EMC)", desc: "What NUREG-1575 requires when a reading exceeds 3×DCGL_W — and the six-item documentation checklist that prevents an RAI.", path: "/blog/elevated-measurement-comparison-marssim-emc", tag: "Statistics" },
              { title: "Background Reference Area Selection", desc: "The four criteria NRC reviewers check first, why reference area RAIs are so common, and the pre-survey validation checklist.", path: "/blog/marssim-background-reference-area-selection", tag: "Technical Guide" },
              { title: "FSS Report: Section-by-Section Structure", desc: "Every section the NRC requires, what reviewers look for in each one, and the two structural errors that cause most report RAIs.", path: "/blog/fss-report-structure-nureg-1575-nrc-format", tag: "Regulatory Guidance" },
            ].map(a => (
              <button
                key={a.path}
                onClick={() => setLoc(a.path)}
                className="text-left p-5 bg-card border border-border rounded-2xl hover:border-primary/30 transition-colors space-y-2 group"
              >
                <span className="text-[9px] font-mono text-primary uppercase tracking-widest">{a.tag}</span>
                <h3 className="font-bold text-foreground text-sm leading-snug group-hover:text-primary transition-colors">{a.title}</h3>
                <p className="text-xs text-muted-foreground leading-relaxed">{a.desc}</p>
                <span className="text-xs font-medium text-primary">Read guide →</span>
              </button>
            ))}
          </div>
        </section>

        {/* Final CTA */}
        <section className="text-center space-y-5 py-8">
          <h2 className="text-3xl font-display font-bold text-foreground">Ready to Modernize Your MARSSIM Surveys?</h2>
          <p className="text-muted-foreground max-w-lg mx-auto">Join nuclear decommissioning professionals using Kojie to manage MARSSIM surveys, automate WRS testing, and generate NRC-ready FSS reports.</p>
          <div className="flex flex-wrap justify-center gap-4">
            <a
              href={PLATFORM_URL}
              className="px-8 py-3.5 rounded-xl bg-primary text-primary-foreground font-bold text-lg hover:opacity-90 transition-opacity"
            >
              Access Kojie Free →
            </a>
            <button
              onClick={() => setLoc("/wrs-calculator")}
              className="px-8 py-3.5 rounded-xl border border-border text-foreground hover:border-primary/50 transition-colors"
            >
              Try the Free WRS Calculator
            </button>
          </div>
        </section>
      </div>
    </>
  );
}
