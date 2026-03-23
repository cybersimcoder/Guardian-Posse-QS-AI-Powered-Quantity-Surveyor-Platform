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
    desc: "The only purpose-built AI platform for MARSSIM Final Status Survey management — survey unit tracking, statistical analysis, and NRC-ready reporting.",
    path: "/marssim-software",
    color: "from-accent/20 to-transparent",
    border: "hover:border-accent/50",
    iconBg: "bg-accent/10 text-accent",
    badge: "Platform",
  },
  {
    icon: <BookOpen className="w-7 h-7" />,
    title: "Expert Blog",
    desc: "Deep technical guides on MARSSIM methodology, DCGL calculations, NRC license termination, and the future of AI in nuclear decommissioning.",
    path: "/blog",
    color: "from-cyan-500/20 to-transparent",
    border: "hover:border-cyan-500/50",
    iconBg: "bg-cyan-500/10 text-cyan-400",
    badge: "5 Articles",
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
        title="Kojie — Free Nuclear Decommissioning Tools | DCGL Calculator, MARSSIM Software"
        description="Free tools for nuclear decommissioning professionals: DCGL Calculator, MARSSIM Wilcoxon Rank Sum Test Calculator, NRC license termination guidance, and AI-powered survey management. Powered by Guardian Posse."
        keywords="DCGL calculator, MARSSIM software, nuclear decommissioning, NRC license termination, Wilcoxon rank sum test, C-14 DCGL, H-3 tritium decommissioning, 10 CFR 20.1402"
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
              Free DCGL calculators, MARSSIM statistical tools, and expert guidance — built by nuclear decommissioning specialists. No login required.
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
              { slug: "marssim-software-2026", title: "The Only Purpose-Built MARSSIM FSS Software in 2026", cat: "Software" },
              { slug: "dcgl-calculator-guide", title: "DCGL Calculator: C-14 & H-3 NRC Unrestricted Release Criteria", cat: "Technical Guide" },
              { slug: "nrc-license-termination-checklist", title: "NRC License Termination: The 14-Step Checklist (10 CFR 20.1402)", cat: "Regulatory" },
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
