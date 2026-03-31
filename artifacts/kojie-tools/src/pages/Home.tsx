import { useLocation } from "wouter";
import { Calculator, BarChart2, BookOpen, Shield, Zap, ChevronRight, Radiation, FileText, Eye, Grid3x3, ScanLine, ArrowRightLeft, CheckCircle2, AlertTriangle, Hash } from "lucide-react";
import SiteMeta from "@/components/SiteMeta";
import { PLATFORM_URL } from "@/lib/platform";
import LeadCaptureForm from "@/components/LeadCaptureForm";

const tools = [
  {
    icon: <Calculator className="w-7 h-7" />,
    title: "DCGL Calculator",
    desc: "Calculate Derived Concentration Guideline Levels for C-14, H-3, and other isotopes. Compare measurements to NRC unrestricted release criteria per 10 CFR 20.1402.",
    path: "/dcgl-calculator",
    color: "from-primary/20 to-transparent",
    border: "hover:border-primary/50",
    iconBg: "bg-primary/10 text-primary",
    badge: "Free Tool",
  },
  {
    icon: <BarChart2 className="w-7 h-7" />,
    title: "WRS Test Calculator",
    desc: "Run the MARSSIM Wilcoxon Rank Sum test on your survey unit data. Get instant pass/fail determinations with statistical output for regulatory submission.",
    path: "/wrs-calculator",
    color: "from-secondary/20 to-transparent",
    border: "hover:border-secondary/50",
    iconBg: "bg-secondary/10 text-secondary",
    badge: "Free Tool",
  },
  {
    icon: <Radiation className="w-7 h-7" />,
    title: "MARSSIM Software",
    desc: "The only purpose-built AI platform for MARSSIM FSS management — survey unit tracking, elevated measurement comparison, FSS report compilation, and NRC-ready output.",
    path: "/marssim-software",
    color: "from-accent/20 to-transparent",
    border: "hover:border-accent/50",
    iconBg: "bg-accent/10 text-accent",
    badge: "Platform",
  },
  {
    icon: <BookOpen className="w-7 h-7" />,
    title: "Expert Blog",
    desc: "Deep technical guides on MARSSIM methodology, DCGL calculations, FSS report writing, elevated measurement comparison, NRC information requests, and the future of AI in nuclear decommissioning.",
    path: "/blog",
    color: "from-cyan-500/20 to-transparent",
    border: "hover:border-cyan-500/50",
    iconBg: "bg-cyan-500/10 text-cyan-400",
    badge: "29 Articles",
  },
];

const stats = [
  { value: "~4,000", label: "Active NRC material licenses in the US" },
  { value: "$50B+", label: "US nuclear decommissioning market" },
  { value: "0", label: "Purpose-built MARSSIM software (before us)" },
  { value: "4-Agent", label: "AI consensus for every determination" },
];

export default function Home() {
  const [, setLoc] = useLocation();

  return (
    <>
      <SiteMeta
        title="Kojie — Free Nuclear Decommissioning Tools | DCGL Calculator, MARSSIM Software, FSS Report"
        description="Free tools for nuclear decommissioning professionals: DCGL Calculator for C-14 &amp; H-3, MARSSIM Wilcoxon Rank Sum Test, sum of fractions, DAC calculator, and 29 expert blog articles. No login required. Powered by Guardian Posse, LLC."
        keywords="DCGL calculator, MARSSIM software, nuclear decommissioning, NRC license termination, Wilcoxon rank sum test, C-14 DCGL, H-3 tritium decommissioning, 10 CFR 20.1402, FSS report template, elevated measurement comparison EMC test, nuclear decommissioning cost per square foot, background reference area MARSSIM, NRC additional information request, sum of fractions nuclear, DAC calculator nuclear"
        canonical="https://kojie.works/kojie-tools/"
        jsonLd={{
          "@context": "https://schema.org",
          "@type": "CollectionPage",
          "name": "Kojie — Free Nuclear Decommissioning Tools",
          "description": "Free DCGL calculators, MARSSIM WRS and Sign Test, sum of fractions, DAC calculator, and 29 expert articles for nuclear decommissioning professionals.",
          "url": "https://kojie.works/kojie-tools/",
          "publisher": {
            "@type": "Organization",
            "name": "Guardian Posse, LLC",
            "url": "https://kojie.works",
            "logo": { "@type": "ImageObject", "url": "https://kojie.works/kojie-tools/kojie-logo.jpg" }
          },
          "hasPart": [
            { "@type": "SoftwareApplication", "name": "DCGL Calculator", "url": "https://kojie.works/kojie-tools/dcgl-calculator" },
            { "@type": "SoftwareApplication", "name": "MARSSIM WRS & Sign Test Calculator", "url": "https://kojie.works/kojie-tools/wrs-calculator" },
            { "@type": "SoftwareApplication", "name": "DAC Calculator", "url": "https://kojie.works/kojie-tools/dac-calculator" },
            { "@type": "SoftwareApplication", "name": "Sum of Fractions Calculator", "url": "https://kojie.works/kojie-tools/sum-of-fractions" },
            { "@type": "SoftwareApplication", "name": "MARSSIM Sample Size Calculator", "url": "https://kojie.works/kojie-tools/sample-size-calculator" }
          ]
        }}
      />
      <div className="max-w-6xl mx-auto px-4 sm:px-6 py-16 space-y-24">

        {/* Hero */}
        <section className="text-center space-y-6 relative">
          <div className="absolute inset-0 -top-20 bg-primary/5 rounded-full blur-[120px] pointer-events-none" />
          <div className="relative">
            <div className="inline-flex items-center gap-2 px-4 py-1.5 rounded-full bg-primary/10 border border-primary/20 text-primary text-xs font-mono uppercase tracking-widest mb-6">
              <Zap className="w-3 h-3" />
              Free Tools for Nuclear Decommissioning Professionals
            </div>
            <h1 className="text-4xl sm:text-6xl font-display font-bold text-foreground leading-tight">
              Solve Nuclear<br />
              <span className="text-primary">Decommissioning</span><br />
              Problems with AI
            </h1>
            <p className="mt-6 text-lg text-muted-foreground max-w-2xl mx-auto leading-relaxed">
              Free DCGL calculators, MARSSIM statistical tools, FSS report guidance, and expert articles — built by nuclear decommissioning specialists.
            </p>
            <div className="flex flex-wrap justify-center gap-4 mt-8">
              <button
                onClick={() => setLoc("/dcgl-calculator")}
                className="px-6 py-3 rounded-xl bg-primary text-primary-foreground font-bold hover:opacity-90 transition-opacity flex items-center gap-2"
              >
                <Calculator className="w-4 h-4" /> DCGL Calculator
              </button>
              <button
                onClick={() => setLoc("/wrs-calculator")}
                className="px-6 py-3 rounded-xl border border-border text-foreground hover:border-primary/50 transition-colors flex items-center gap-2"
              >
                <BarChart2 className="w-4 h-4" /> WRS Test Calculator
              </button>
            </div>
          </div>
        </section>

        {/* Stats */}
        <section className="grid grid-cols-2 sm:grid-cols-4 gap-4">
          {stats.map(s => (
            <div key={s.label} className="p-5 bg-card border border-border rounded-2xl text-center">
              <p className="text-2xl font-mono font-bold text-primary">{s.value}</p>
              <p className="text-xs text-muted-foreground mt-1 leading-relaxed">{s.label}</p>
            </div>
          ))}
        </section>

        {/* Tools Grid */}
        <section className="space-y-6">
          <div className="text-center">
            <h2 className="text-2xl font-display font-bold text-foreground">Free Tools & Resources</h2>
            <p className="text-muted-foreground mt-2">Built for Radiation Protection Surveyors, QS professionals, and nuclear facility managers</p>
          </div>
          <div className="grid sm:grid-cols-2 gap-5">
            {tools.map(t => (
              <button
                key={t.title}
                onClick={() => setLoc(t.path)}
                className={`text-left group p-6 rounded-2xl bg-gradient-to-br ${t.color} bg-card border border-border transition-all duration-300 hover:-translate-y-1 hover:shadow-xl ${t.border} relative overflow-hidden`}
              >
                <div className="flex items-start justify-between mb-4">
                  <div className={`p-3 rounded-xl ${t.iconBg}`}>{t.icon}</div>
                  <span className="text-[10px] font-mono text-muted-foreground border border-border rounded-full px-2 py-0.5">{t.badge}</span>
                </div>
                <h3 className="text-lg font-bold text-foreground mb-2">{t.title}</h3>
                <p className="text-sm text-muted-foreground leading-relaxed">{t.desc}</p>
                <div className="flex justify-end mt-4">
                  <ChevronRight className="w-4 h-4 text-muted-foreground group-hover:text-foreground group-hover:translate-x-1 transition-all" />
                </div>
              </button>
            ))}
          </div>
        </section>

        {/* Vision Intelligence Section */}
        <section className="space-y-10">
          <div className="text-center space-y-3">
            <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-orange-500/10 border border-orange-500/20 text-orange-400 text-xs font-mono uppercase tracking-widest">
              <Eye className="w-3 h-3" />
              AI Vision Intelligence
            </div>
            <h2 className="text-3xl font-display font-bold text-foreground">
              95%+ Item Detection from <span className="text-primary">Any Site Photo</span>
            </h2>
            <p className="text-muted-foreground max-w-2xl mx-auto leading-relaxed">
              Single-pass vision misses 15–20% of items. Kojie's tiled grid engine splits every image into overlapping zones, assigns each zone to an independent AI agent, then applies precision deduplication math — the same approach used in satellite imagery analysis, now applied to nuclear decommissioning photography.
            </p>
          </div>

          {/* How it works strip */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            {[
              { icon: <Grid3x3 className="w-5 h-5" />, step: "01", label: "Tile Grid", desc: "Image split into N×M overlapping zones (25% overlap)" },
              { icon: <Eye className="w-5 h-5" />, step: "02", label: "4-Agent Scan", desc: "Each tile analyzed independently by GPT-4o & Grok Vision" },
              { icon: <Hash className="w-5 h-5" />, step: "03", label: "Dedup Math", desc: "Edge items counted 0.5× — no double-counting across boundaries" },
              { icon: <CheckCircle2 className="w-5 h-5" />, step: "04", label: "Calibrated Output", desc: "Reference objects convert pixel counts to real-world m² / linear m" },
            ].map(s => (
              <div key={s.step} className="p-4 bg-card border border-border rounded-xl space-y-2">
                <div className="flex items-center gap-2">
                  <span className="text-[10px] font-mono text-muted-foreground">{s.step}</span>
                  <div className="p-1.5 rounded-lg bg-primary/10 text-primary">{s.icon}</div>
                </div>
                <p className="text-sm font-bold text-foreground">{s.label}</p>
                <p className="text-xs text-muted-foreground leading-relaxed">{s.desc}</p>
              </div>
            ))}
          </div>

          {/* Worked Examples */}
          <div className="grid sm:grid-cols-3 gap-5">

            {/* Example 1 — Pano OCR */}
            <div className="rounded-2xl border border-border bg-card overflow-hidden flex flex-col">
              <div className="bg-gradient-to-r from-orange-500/10 to-transparent px-5 pt-5 pb-3 border-b border-border">
                <div className="flex items-center gap-2 mb-1">
                  <ScanLine className="w-4 h-4 text-orange-400" />
                  <span className="text-xs font-mono text-orange-400 uppercase tracking-wider">Panoramic OCR</span>
                </div>
                <p className="text-sm font-bold text-foreground">Room 2013 — Hot Cell 360° Survey</p>
                <p className="text-[11px] text-muted-foreground mt-0.5">2×6 tile grid · 12 zones · 28 sec</p>
              </div>
              <div className="p-5 flex-1 space-y-3 font-mono text-xs">
                <div className="space-y-1.5">
                  <p className="text-muted-foreground uppercase tracking-wider text-[9px]">Extracted fields</p>
                  {[
                    { label: "Room numbers", value: "Rm 2013, Rm 2013-A", ok: true },
                    { label: "Radiation postings", value: "HIGH RADIATION AREA × 3", ok: true },
                    { label: "DCGL readings", value: "4,820 dpm/100cm² (C-14)", ok: true },
                    { label: "Survey date", value: "2026-03-18", ok: true },
                    { label: "RPS signature", value: "R. Collins / CFS", ok: true },
                    { label: "Hazard label", value: "CONTAMINATION AREA — NE corner", warn: true },
                  ].map(row => (
                    <div key={row.label} className="flex items-start justify-between gap-2">
                      <span className="text-muted-foreground shrink-0">{row.label}</span>
                      <span className={`text-right ${row.warn ? "text-orange-400" : "text-primary"}`}>{row.value}</span>
                    </div>
                  ))}
                </div>
                <div className="pt-2 border-t border-border flex items-center gap-1.5">
                  <CheckCircle2 className="w-3 h-3 text-green-400" />
                  <span className="text-green-400">Sovereign 144 hash signed</span>
                </div>
              </div>
            </div>

            {/* Example 2 — Tiled Count */}
            <div className="rounded-2xl border border-border bg-card overflow-hidden flex flex-col">
              <div className="bg-gradient-to-r from-primary/10 to-transparent px-5 pt-5 pb-3 border-b border-border">
                <div className="flex items-center gap-2 mb-1">
                  <Grid3x3 className="w-4 h-4 text-primary" />
                  <span className="text-xs font-mono text-primary uppercase tracking-wider">Tiled Quantity Takeoff</span>
                </div>
                <p className="text-sm font-bold text-foreground">Level 2 — Survey Sample Points</p>
                <p className="text-[11px] text-muted-foreground mt-0.5">2×3 grid · 6 tiles · 4 agents per tile</p>
              </div>
              <div className="p-5 flex-1 space-y-3 font-mono text-xs">
                <div className="space-y-1.5">
                  <p className="text-muted-foreground uppercase tracking-wider text-[9px]">Agent tile results</p>
                  {[
                    { agent: "SecuritySentinel", model: "Grok-2 Vision", count: 47, conf: "91%" },
                    { agent: "AiOracle", model: "GPT-4o Vision", count: 49, conf: "94%" },
                    { agent: "DataWizard", model: "Gemini 2.5 Flash", count: 46, conf: "88%" },
                    { agent: "ComplianceChief", model: "Claude Sonnet", count: 48, conf: "90%" },
                  ].map(a => (
                    <div key={a.agent} className="flex items-center justify-between">
                      <span className="text-muted-foreground">{a.agent}</span>
                      <span className="text-foreground">{a.count} pts · {a.conf}</span>
                    </div>
                  ))}
                </div>
                <div className="rounded-lg bg-primary/10 border border-primary/20 px-3 py-2 space-y-0.5">
                  <div className="flex justify-between">
                    <span className="text-muted-foreground">Consensus (median)</span>
                    <span className="text-primary font-bold">47.5 survey points</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-muted-foreground">Agreement</span>
                    <span className="text-green-400">STRONG · σ = 1.3</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-muted-foreground">vs single-pass</span>
                    <span className="text-orange-400">+11 items found</span>
                  </div>
                </div>
                <div className="flex items-center gap-1.5">
                  <AlertTriangle className="w-3 h-3 text-orange-400" />
                  <span className="text-orange-400">2 uncovered zones — NCR flagged</span>
                </div>
              </div>
            </div>

            {/* Example 3 — Before/After Delta */}
            <div className="rounded-2xl border border-border bg-card overflow-hidden flex flex-col">
              <div className="bg-gradient-to-r from-secondary/10 to-transparent px-5 pt-5 pb-3 border-b border-border">
                <div className="flex items-center gap-2 mb-1">
                  <ArrowRightLeft className="w-4 h-4 text-secondary" />
                  <span className="text-xs font-mono text-secondary uppercase tracking-wider">Before / After Delta</span>
                </div>
                <p className="text-sm font-bold text-foreground">Phase 1→2 Decon Progress</p>
                <p className="text-[11px] text-muted-foreground mt-0.5">Parallel tiled analysis · 56 sec total</p>
              </div>
              <div className="p-5 flex-1 space-y-3 font-mono text-xs">
                <div className="space-y-1.5">
                  <p className="text-muted-foreground uppercase tracking-wider text-[9px]">Quantity delta</p>
                  {[
                    { label: "Before (Phase 1)", value: "241 decon items", neutral: true },
                    { label: "After (Phase 2)", value: "147 items removed", ok: true },
                    { label: "Δ Progress", value: "+61.0% complete", ok: true },
                    { label: "Tile agreement", value: "HIGH · σ² = 1.8", ok: true },
                  ].map(row => (
                    <div key={row.label} className="flex items-start justify-between gap-2">
                      <span className="text-muted-foreground shrink-0">{row.label}</span>
                      <span className={row.ok ? "text-green-400" : "text-foreground"}>{row.value}</span>
                    </div>
                  ))}
                </div>
                <div className="rounded-lg bg-orange-500/10 border border-orange-500/20 px-3 py-2">
                  <div className="flex items-start gap-1.5">
                    <AlertTriangle className="w-3 h-3 text-orange-400 mt-0.5 shrink-0" />
                    <span className="text-orange-400">ComplianceChief: 1 missing radiation area sign — MARSSIM NCR auto-triggered</span>
                  </div>
                </div>
                <div className="pt-1 border-t border-border flex items-center gap-1.5">
                  <CheckCircle2 className="w-3 h-3 text-primary" />
                  <span className="text-primary">Claim evidence package: S144-TILE-A3F8…</span>
                </div>
              </div>
            </div>

          </div>

          {/* Accuracy callout */}
          <div className="rounded-2xl border border-primary/20 bg-primary/5 p-6 flex flex-col sm:flex-row items-center gap-6 text-center sm:text-left">
            <div className="shrink-0 w-16 h-16 rounded-2xl bg-primary/10 border border-primary/20 flex items-center justify-center">
              <span className="text-2xl font-display font-bold text-primary">95%</span>
            </div>
            <div className="flex-1">
              <p className="font-bold text-foreground text-lg">Recall accuracy with tiled analysis</p>
              <p className="text-sm text-muted-foreground mt-1 leading-relaxed">
                Standard single-pass vision achieves ~75–80% recall on complex site photography. Kojie's tiled grid engine matches purpose-trained YOLO models on general imagery — without needing a labeled training dataset. Each result is Sovereign 144 verified and admissible as NRC progress claim evidence.
              </p>
            </div>
            <a href={PLATFORM_URL} className="shrink-0 px-5 py-2.5 rounded-xl bg-primary text-primary-foreground text-sm font-bold hover:opacity-90 transition-opacity whitespace-nowrap">
              Try It Free →
            </a>
          </div>
        </section>

        {/* 5 Real Problems section */}
        <section className="space-y-8">
          <div className="text-center space-y-3">
            <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-secondary/10 border border-secondary/20 text-secondary text-xs font-mono uppercase tracking-widest">
              <Shield className="w-3 h-3" />
              Gaps We Fill
            </div>
            <h2 className="text-3xl font-display font-bold text-foreground">
              5 Problems <span className="text-secondary">Nobody Solved</span> — Until Now
            </h2>
            <p className="text-muted-foreground max-w-2xl mx-auto leading-relaxed">
              Nuclear decommissioning professionals have been working around missing tools for decades. These are the five most critical gaps — and how Kojie closes each one.
            </p>
          </div>
          <div className="space-y-3">
            {[
              {
                num: "01",
                problem: "Elevated Measurement Comparison — no calculator existed",
                search: "\"elevated measurement comparison test nuclear\"",
                solution: "When a reading exceeds 3×DCGL_W, NUREG-1575 requires an EMC test before survey unit acceptance. Every RPS professional faces this moment. No public calculator existed for the Z-score, critical value comparison, or remediation trigger determination — until Kojie.",
                color: "border-l-primary",
                tag: "EMC Test",
                blogPath: "/blog/elevated-measurement-comparison-marssim-emc",
              },
              {
                num: "02",
                problem: "FSS report template — NUREG-1575 format, NRC-acceptable",
                search: "\"final status survey report template NRC format\"",
                solution: "The NUREG-1575 Appendix H format is dense and unforgiving. Facilities compile survey data but fail NRC review because the report structure is wrong, required certifications are missing, or ALARA demonstrations are buried. Kojie generates FSS report sections directly from survey unit data.",
                color: "border-l-secondary",
                tag: "FSS Report",
                blogPath: "/blog/nrc-fss-report-rai-prevention",
              },
              {
                num: "03",
                problem: "Nuclear decommissioning cost per square foot — no public benchmarks",
                search: "\"nuclear decommissioning cost per square foot estimate\"",
                solution: "Research laboratory decommissioning costs range from $12/sqft (lightly impacted, single isotope) to $95+/sqft (Class 1 hot cells, mixed contamination, structural decon required). No public database of these benchmarks existed. Kojie's QS engine uses real BOQ data to generate site-specific cost estimates.",
                color: "border-l-orange-500",
                tag: "Cost Estimate",
                blogPath: "/blog/nuclear-decommissioning-cost-per-square-foot-research-lab",
              },
              {
                num: "04",
                problem: "Background reference area selection — criteria nobody explains clearly",
                search: "\"background reference area selection criteria MARSSIM\"",
                solution: "Choosing an invalid reference area invalidates every WRS test in your FSS. NUREG-1575 Chapter 4 requires geographic proximity, same media type, no facility influence — but gives no decision checklist. Facilities routinely get NRC RAIs on this single point. Kojie validates reference area selections against all four NUREG criteria.",
                color: "border-l-cyan-400",
                tag: "Reference Area",
                blogPath: "/blog/marssim-background-reference-area-selection",
              },
              {
                num: "05",
                problem: "NRC additional information requests — how to prevent them",
                search: "\"NRC RAI decommissioning additional information request\"",
                solution: "An NRC Request for Additional Information on an FSS report halts license termination by 6–18 months and costs $50,000–$200,000 in staff time and consultant fees. The 11 most common RAI triggers are all checkable before submission. Kojie's compliance review runs every check automatically before the report leaves the facility.",
                color: "border-l-red-400",
                tag: "NRC RAI Prevention",
                blogPath: "/blog/nrc-fss-report-rai-prevention",
              },
            ].map(item => (
              <div key={item.num} className={`flex gap-5 p-5 bg-card border border-border border-l-4 ${item.color} rounded-xl`}>
                <div className="shrink-0 text-[10px] font-mono text-muted-foreground pt-0.5 w-5">{item.num}</div>
                <div className="flex-1 space-y-1.5">
                  <div className="flex flex-wrap items-center gap-2">
                    <p className="font-bold text-foreground text-sm">{item.problem}</p>
                    <span className="text-[9px] font-mono text-muted-foreground border border-border rounded-full px-2 py-0.5">{item.tag}</span>
                  </div>
                  <p className="text-[11px] font-mono text-muted-foreground/70 italic">{item.search}</p>
                  <p className="text-sm text-muted-foreground leading-relaxed">{item.solution}</p>
                  {item.blogPath && (
                    <button
                      onClick={() => setLoc(item.blogPath!)}
                      className="text-xs font-medium text-primary hover:underline underline-offset-2 mt-0.5 text-left"
                    >
                      Read our guide →
                    </button>
                  )}
                </div>
              </div>
            ))}
          </div>
          <div className="text-center">
            <button
              onClick={() => setLoc("/blog/nrc-fss-report-rai-prevention")}
              className="inline-flex items-center gap-2 text-sm text-primary hover:underline"
            >
              Read: 5 Reasons the NRC Sends RAIs on FSS Reports — and How to Prevent Each One
              <ChevronRight className="w-3 h-3" />
            </button>
          </div>
        </section>

        {/* About + CTA */}
        <section className="relative overflow-hidden rounded-2xl border border-primary/20 bg-card p-10 text-center">
          <div className="absolute inset-0 bg-gradient-to-br from-primary/5 via-transparent to-secondary/5" />
          <div className="relative space-y-4">
            <div className="flex justify-center">
              <div className="w-12 h-12 rounded-xl bg-primary/10 border border-primary/20 flex items-center justify-center">
                <Shield className="w-6 h-6 text-primary" />
              </div>
            </div>
            <h2 className="text-2xl font-display font-bold text-foreground">Ready for the Full Platform?</h2>
            <p className="text-muted-foreground max-w-xl mx-auto leading-relaxed">
              Kojie is the world's first AI-powered MARSSIM survey management and quantity surveying platform for nuclear decommissioning. 4-agent consensus, Sovereign 144 verification, and full regulatory reporting for NRC and KDHE.
            </p>
            <div className="flex flex-wrap justify-center gap-4 pt-2">
              <a
                href={PLATFORM_URL}
                className="px-6 py-3 rounded-xl bg-primary text-primary-foreground font-bold hover:opacity-90 transition-opacity"
              >
                Access Kojie Platform →
              </a>
              <button
                onClick={() => setLoc("/marssim-software")}
                className="px-6 py-3 rounded-xl border border-border text-foreground hover:border-primary/50 transition-colors"
              >
                Learn More
              </button>
            </div>
          </div>
        </section>

        {/* Featured Blog */}
        <section className="space-y-6">
          <div className="flex items-center justify-between">
            <h2 className="text-2xl font-display font-bold text-foreground">Latest Articles</h2>
            <button onClick={() => setLoc("/blog")} className="text-primary text-sm hover:underline flex items-center gap-1">
              View all <ChevronRight className="w-3 h-3" />
            </button>
          </div>
          <div className="grid sm:grid-cols-3 gap-5">
            {[
              { slug: "nrc-fss-report-rai-prevention", title: "5 Reasons the NRC Sends RAIs on FSS Reports — and How to Prevent Each One", cat: "Regulatory Guidance" },
              { slug: "minimum-detectable-concentration-nuclear", title: "MDC Calculator for MARSSIM: Field Instrument Detection Limits Explained", cat: "Technical Guide" },
              { slug: "marssim-survey-unit-classification", title: "Survey Unit Classification: How to Get Class 1, 2, and 3 Right", cat: "Technical Guide" },
            ].map(post => (
              <button
                key={post.slug}
                onClick={() => setLoc(`/blog/${post.slug}`)}
                className="text-left p-5 bg-card border border-border rounded-xl hover:border-primary/30 transition-colors group"
              >
                <span className="text-[10px] font-mono text-primary uppercase tracking-wider">{post.cat}</span>
                <h3 className="text-sm font-bold text-foreground mt-2 leading-snug group-hover:text-primary transition-colors">{post.title}</h3>
                <div className="flex items-center gap-1 mt-3 text-xs text-muted-foreground">
                  <FileText className="w-3 h-3" />
                  <span>Read article →</span>
                </div>
              </button>
            ))}
          </div>
        </section>

        {/* Lead Capture */}
        <section>
          <LeadCaptureForm source="home" />
        </section>
      </div>
    </>
  );
}
