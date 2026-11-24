import SiteMeta from "@/components/SiteMeta";
import { useLocation } from "wouter";
import {
  Building2, DollarSign, Calendar, TrendingUp, CheckCircle2, ChevronRight,
  Zap, Layers, Ruler, Wrench, BarChart2, Shield, ArrowRight, Users, Star, Clock
} from "lucide-react";

const PHASES = [
  {
    num: "01",
    title: "Pre-Development & Feasibility",
    timing: "Before hiring your design team",
    color: "border-l-primary text-primary",
    bg: "bg-primary/5 border-primary/20",
    icon: <DollarSign className="w-5 h-5" />,
    tools: [
      { label: "Construction Feasibility Estimator", path: "/construction-feasibility", desc: "Budget range (low/mid/high), cost per SF, soft costs, contingency, financing carry, and construction schedule in 60 seconds. Board-ready." },
      { label: "EVM Calculator", path: "/evm-calculator", desc: "Set baseline budget now — track SPI, CPI, EAC, and TCPI from Day 1 when construction starts." },
      { label: "Data Center TCO Calc", path: "/data-center-tco", desc: "For mission-critical facilities: 5-year total cost of ownership including energy, maintenance, and staffing." },
    ],
    value: "Go/No-Go decision with a capital budget number your CFO can defend to the board in 15 minutes."
  },
  {
    num: "02",
    title: "Schematic Design (SD) — Structural",
    timing: "Working with your structural engineer",
    color: "border-l-orange-400 text-orange-400",
    bg: "bg-orange-500/5 border-orange-500/20",
    icon: <Layers className="w-5 h-5" />,
    tools: [
      { label: "Post Footing Calculator", path: "/carpenter-post-footing", desc: "Column spacing and tributary area → footing size, concrete volume, reinforcement. Verify your structural engineer's spot footings." },
      { label: "Stair Calculator", path: "/carpenter-stair-calculator", desc: "IRC 2021 code check on every egress stair — riser/tread, Blondel comfort, stringer angle. Verify before CDs are issued." },
      { label: "Rafter Calculator", path: "/carpenter-rafter-calculator", desc: "Verify roof framing geometry — common, hip, valley, jack lengths before structural drawings are complete." },
      { label: "Structural Fastener Torque", path: "/carpenter-fastener-torque", desc: "Lag withdrawal capacity (NDS 2018), AISC bolt torque, A325/A490 — the numbers you need to review connection schedules." },
    ],
    value: "Walk into SD review able to spot-check structural geometry and connection schedules. No engineering degree required."
  },
  {
    num: "03",
    title: "Design Development (DD) — MEP Systems",
    timing: "Coordinating mechanical, electrical, and plumbing",
    color: "border-l-blue-400 text-blue-400",
    bg: "bg-blue-500/5 border-blue-500/20",
    icon: <Zap className="w-5 h-5" />,
    tools: [
      { label: "Transformer Sizing (NEC 450)", path: "/transformer-sizing", desc: "Verify your electrical engineer's service entrance sizing — next standard kVA, OCP, available fault current at LV bus." },
      { label: "Wire Sizing Calculator", path: "/wire-sizing-calculator", desc: "NEC 310 ampacity table — spot-check feeder and branch circuit conductors against your electrical drawings." },
      { label: "Voltage Drop Calculator", path: "/voltage-drop-calculator", desc: "Long feeder runs → verify voltage drop stays within NEC 3% branch / 5% total limits." },
      { label: "Water Supply Pipe Sizing", path: "/pipefitter-pipe-sizing", desc: "Hunter's Method: verify your plumber's domestic water service sizing — fixture units → design GPM → pipe diameter." },
      { label: "HVAC Duct Sizing", path: "/hvac-duct-sizing", desc: "Equal friction method — round duct diameter from CFM and friction rate. Verify HVAC drawings before issue for bid." },
      { label: "CFM & Air Changes per Hour", path: "/hvac-cfm-calculator", desc: "ASHRAE 62.2 ventilation check — verify outside air quantities for each occupancy type." },
    ],
    value: "Own the MEP coordination meeting. Catch sizing errors before they become RFIs during construction."
  },
  {
    num: "04",
    title: "Construction Documents (CD) — Commissioning",
    timing: "Data centers and mission-critical facilities",
    color: "border-l-secondary text-secondary",
    bg: "bg-secondary/5 border-secondary/20",
    icon: <Shield className="w-5 h-5" />,
    tools: [
      { label: "Generator Load Bank Sizing", path: "/dc-load-bank-sizing", desc: "NFPA 110 step-load test plan — 25%→50%→100%, hold times, fuel per step, 72-hr total. Required by the authority having jurisdiction." },
      { label: "UPS Transfer Time & Ride-Through", path: "/ups-transfer-time", desc: "ITIC/CBEMA curve compliance — verify your UPS bridges the generator start window before you sign off on the spec." },
      { label: "Commissioning Load Step Planner", path: "/dc-commissioning-planner", desc: "Thermal τ hold times — confirm your commissioning agent's step plan reaches equilibrium before stepping up." },
      { label: "Power & Cooling Redundancy (N+1/2N)", path: "/dc-redundancy-sizing", desc: "Verify Tier II/III/IV module counts against your basis of design — the Uptime Institute will check." },
      { label: "System Availability & MTBF", path: "/dc-availability-mtbf", desc: "MTBF/MTTR → system availability → annual downtime hours and cost. Defend your SLA in the board presentation." },
    ],
    value: "Sign off on commissioning specs knowing the numbers, not just the words."
  },
  {
    num: "05",
    title: "Construction Phase — Project Controls",
    timing: "From groundbreaking through TCO",
    color: "border-l-emerald-400 text-emerald-400",
    bg: "bg-emerald-500/5 border-emerald-500/20",
    icon: <BarChart2 className="w-5 h-5" />,
    tools: [
      { label: "EVM Calculator", path: "/evm-calculator", desc: "Weekly SPI/CPI — know before your CM tells you. EAC, ETC, TCPI, and variance at completion on one screen." },
      { label: "TCPI Calculator", path: "/tcpi-calculator", desc: "To-Complete Performance Index — the single number that tells you if finishing on budget is still achievable." },
      { label: "Monte Carlo Risk Analysis", path: "/monte-carlo-risk", desc: "P50 / P80 / P90 cost and schedule outcomes — show your board the confidence interval, not just the plan." },
      { label: "Labor Rate / Burden Calculator", path: "/labor-rate-calculator", desc: "Verify contractor billing rates against prevailing wage — Davis-Bacon compliance for public projects." },
    ],
    value: "Show the board a dashboard, not a status update. Know the finish before the CM does."
  },
];

const STATS = [
  { value: "0 ms", label: "Time to first calculation", sub: "No login. No install. No sales call." },
  { value: "Free", label: "All 172 tools — forever", sub: "Product-led growth: use it before you pay" },
  { value: "5 phases", label: "Full design lifecycle", sub: "Pre-dev → schematic → DD → CDs → construction" },
  { value: "1 platform", label: "Nuclear through construction", sub: "Every discipline. One bookmark." },
];

const PLG_CARDS = [
  {
    co: "Figma",
    tactic: "Free tier with unlimited projects, paid for collaboration",
    our: "267 free calculators, no account. Guardian QS for project management."
  },
  {
    co: "Notion",
    tactic: "Frictionless onboarding — full product on day one, pay when your team grows",
    our: "Full engineering calculator suite on day one. Pay for MARSSIM survey management, ALARA tracking, and progress claims."
  },
  {
    co: "Linear",
    tactic: "Built for the people who do the work, not the people who report on it",
    our: "Built by engineers for engineers. Every tool calibrated to the actual code — NEC, NFPA, IRC, AISC, ASME."
  },
  {
    co: "Canva",
    tactic: "Gave away what Adobe charged $600/year for",
    our: "We give away what A/E firms charge $400/hr for. Once you're hooked on the tools, Guardian QS manages the whole project."
  },
];

export default function ConstructionManagement() {
  const [, nav] = useLocation();

  return (
    <div className="min-h-screen bg-background text-foreground">
      <SiteMeta
        title="Construction Management Tools for Executives | Initial Design Planning Guide | Kojie"
        description="How C-suite executives use 267 free Kojie.works engineering calculators for construction project initial design — from feasibility through commissioning. Pre-development budget, structural review, MEP coordination, and construction phase controls."
        keywords="construction management software executives, construction project planning tools, building feasibility calculator CEO, construction initial design tools, commercial construction budget estimator, construction management C suite, construction project controls dashboard, how to plan construction project executive"
        canonical="https://kojie.works/kojie-tools/construction-management"
      />

      <div className="max-w-5xl mx-auto px-4 sm:px-6 py-14">

        <div className="mb-12 text-center">
          <p className="text-xs font-bold font-mono tracking-widest text-primary mb-4 uppercase">Construction Management · Executive Toolkit</p>
          <h1 className="text-4xl sm:text-5xl font-black tracking-tight text-foreground mb-5 leading-tight">
            How C-Suite Executives Use<br />
            <span className="text-primary">Engineering Tools</span> to Own<br />
            Their Construction Projects
          </h1>
          <p className="text-muted-foreground text-lg max-w-2xl mx-auto mb-8">
            267 free calculators. No login. No sales call. The same numbers your structural engineers, MEP consultants, and commissioning agents run — available to you right now, in your browser.
          </p>
          <div className="flex flex-wrap gap-3 justify-center">
            <button
              onClick={() => nav("/construction-feasibility")}
              className="flex items-center gap-2 bg-primary text-white font-bold px-6 py-3 rounded-xl hover:bg-primary/90 transition-colors"
            >
              <Building2 className="w-5 h-5" />
              Start with Feasibility Estimator
              <ArrowRight className="w-4 h-4" />
            </button>
            <a
              href="https://calendly.com/cpwe"
              target="_blank"
              rel="noopener noreferrer"
              className="flex items-center gap-2 border border-border text-foreground font-bold px-6 py-3 rounded-xl hover:border-primary/50 hover:text-primary transition-colors"
            >
              <Calendar className="w-5 h-5" />
              Schedule a Call
            </a>
          </div>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 mb-14">
          {STATS.map(s => (
            <div key={s.value} className="rounded-xl border border-border bg-card p-5 text-center">
              <p className="text-2xl font-black text-primary mb-1">{s.value}</p>
              <p className="text-xs font-bold text-foreground mb-1">{s.label}</p>
              <p className="text-xs text-muted-foreground leading-snug">{s.sub}</p>
            </div>
          ))}
        </div>

        <div className="mb-14">
          <h2 className="text-2xl font-black text-foreground mb-2">
            The 5-Phase Executive Playbook
          </h2>
          <p className="text-muted-foreground mb-8">
            From the day you decide to build through TCO — every tool you need at every design gate, with no engineering degree required.
          </p>
          <div className="space-y-6">
            {PHASES.map(ph => (
              <div key={ph.num} className={`rounded-xl border ${ph.bg} p-6`}>
                <div className="flex items-start gap-4 mb-5">
                  <div className={`w-10 h-10 rounded-lg bg-card border border-border flex items-center justify-center shrink-0 ${ph.color}`}>
                    {ph.icon}
                  </div>
                  <div>
                    <div className="flex items-center gap-3 mb-1">
                      <span className={`text-xs font-bold font-mono ${ph.color}`}>{ph.num}</span>
                      <h3 className="text-base font-black text-foreground">{ph.title}</h3>
                    </div>
                    <p className="text-xs text-muted-foreground">{ph.timing}</p>
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 mb-4">
                  {ph.tools.map(t => (
                    <button
                      key={t.path}
                      onClick={() => nav(t.path)}
                      className="flex items-start gap-3 p-3 rounded-lg bg-card border border-border hover:border-primary/50 hover:bg-primary/5 transition-colors text-left group"
                    >
                      <ChevronRight className="w-4 h-4 text-primary mt-0.5 shrink-0" />
                      <div>
                        <p className="text-sm font-semibold text-foreground group-hover:text-primary transition-colors">{t.label}</p>
                        <p className="text-xs text-muted-foreground leading-snug mt-0.5">{t.desc}</p>
                      </div>
                    </button>
                  ))}
                </div>

                <div className="flex items-start gap-2 p-3 rounded-lg bg-card border border-border">
                  <CheckCircle2 className="w-4 h-4 text-primary mt-0.5 shrink-0" />
                  <p className="text-xs text-muted-foreground"><strong className="text-foreground">Executive outcome:</strong> {ph.value}</p>
                </div>
              </div>
            ))}
          </div>
        </div>

        <div className="mb-14 rounded-xl border border-border bg-card p-8">
          <h2 className="text-xl font-black text-foreground mb-2">
            How the Fastest-Growing SaaS Acquire Their First 10,000 Users
          </h2>
          <p className="text-muted-foreground text-sm mb-6">
            Figma, Notion, Linear, Canva — they all used the same playbook: <strong className="text-foreground">give away what the incumbents charge for</strong>, let people fall in love with the product, and charge only for the features that require collaboration or project management. Kojie.works is built on that exact model for engineering.
          </p>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 mb-6">
            {PLG_CARDS.map(c => (
              <div key={c.co} className="rounded-lg border border-border p-4">
                <p className="text-xs font-bold font-mono text-primary mb-2 uppercase">{c.co}'s playbook</p>
                <p className="text-xs text-muted-foreground mb-2 italic">"{c.tactic}"</p>
                <p className="text-xs text-foreground flex items-start gap-2">
                  <ArrowRight className="w-3 h-3 mt-0.5 text-primary shrink-0" />
                  {c.our}
                </p>
              </div>
            ))}
          </div>
          <div className="rounded-lg border border-primary/20 bg-primary/5 p-4">
            <p className="text-sm text-foreground">
              <strong className="text-primary">Our growth model:</strong> 267 free calculators drive organic traffic and word-of-mouth. Engineers use the tools, share them with their teams, and their project managers subscribe to Guardian QS. Construction project owners use the feasibility tool, get hooked, and bring their whole project team onto the platform. No sales team required — the tools sell themselves.
            </p>
          </div>
        </div>

        {/* ── Capstone — GP × BFS Joint Public Announcement ──────────────────── */}
        <div className="mb-14 rounded-xl border border-emerald-500/30 bg-emerald-500/5 p-8">
          {/* Co-brand header */}
          <div className="flex items-start gap-4 mb-2">
            <div className="w-12 h-12 rounded-xl bg-emerald-500/10 border border-emerald-500/25 flex items-center justify-center shrink-0">
              <Building2 className="w-6 h-6 text-emerald-400" />
            </div>
            <div className="flex-1 min-w-0">
              <div className="flex flex-wrap items-center gap-2 mb-1.5">
                <span className="text-[10px] font-mono font-bold uppercase tracking-widest text-emerald-400 bg-emerald-500/12 border border-emerald-500/25 rounded px-2 py-0.5">Guardian Posse</span>
                <span className="text-emerald-500/40 font-mono text-sm">×</span>
                <span className="text-[10px] font-mono font-bold uppercase tracking-widest text-emerald-400 bg-emerald-500/12 border border-emerald-500/25 rounded px-2 py-0.5">Brown Federal Services</span>
              </div>
              <h2 className="text-xl font-black text-foreground mb-1">AI-Governed Project Controls — Built for Every Vertical</h2>
              <p className="text-muted-foreground text-sm leading-relaxed">
                Guardian Posse and Brown Federal Services are jointly bringing cryptographically-audited project intelligence to the teams that need it most — nuclear D&D, federal construction, environmental remediation, defense infrastructure, and data center development. One platform. Every vertical. No proprietary lock-in.
              </p>
            </div>
          </div>

          {/* Verticals strip */}
          <div className="flex flex-wrap gap-1.5 mb-6 mt-4">
            {["Nuclear D&D", "Federal Construction", "Environmental Remediation", "Defense Infrastructure", "Data Centers", "Hazmat & Industrial"].map(v => (
              <span key={v} className="text-[10px] font-mono font-semibold uppercase tracking-wider text-emerald-400/80 bg-emerald-500/8 border border-emerald-500/20 rounded px-2 py-0.5">
                {v}
              </span>
            ))}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 mb-6">
            {[
              { icon: <BarChart2 className="w-5 h-5" />, label: "MARSSIM Survey Management", desc: "Survey unit tracking, WRS test, final status reporting" },
              { icon: <Shield className="w-5 h-5" />, label: "ALARA Documentation", desc: "Dose tracking, RWP management, worker protection records" },
              { icon: <DollarSign className="w-5 h-5" />, label: "Progress Claims & BOQ", desc: "Quantity take-off, milestone billing, subcontractor claims" },
              { icon: <TrendingUp className="w-5 h-5" />, label: "Monte Carlo Risk Analysis", desc: "P50/P80/P90 cost and schedule — board-ready charts" },
              { icon: <Users className="w-5 h-5" />, label: "AI Consensus Engine", desc: "Four-agent AI consensus for regulatory and scope decisions" },
              { icon: <Star className="w-5 h-5" />, label: "White-Label Reporting", desc: "NRC-ready documentation with your firm's branding" },
            ].map(f => (
              <div key={f.label} className="rounded-lg border border-emerald-500/15 bg-card p-4">
                <div className="text-emerald-400 mb-2">{f.icon}</div>
                <p className="text-sm font-bold text-foreground mb-1">{f.label}</p>
                <p className="text-xs text-muted-foreground">{f.desc}</p>
              </div>
            ))}
          </div>

          <div className="flex flex-wrap gap-3">
            <a href="https://calendly.com/cpwe" target="_blank" rel="noopener noreferrer"
              className="flex items-center gap-2 bg-emerald-600 text-white font-bold px-5 py-2.5 rounded-xl hover:bg-emerald-500 transition-colors text-sm">
              <Calendar className="w-4 h-4" />
              Talk to the Team
            </a>
            <button onClick={() => nav("/")}
              className="flex items-center gap-2 border border-emerald-500/30 text-emerald-300 font-bold px-5 py-2.5 rounded-xl hover:border-emerald-400/60 hover:text-emerald-200 transition-colors text-sm">
              Browse All 267 Calculators
              <ArrowRight className="w-4 h-4" />
            </button>
          </div>
        </div>

        <div className="rounded-xl border border-border bg-card p-6 text-xs text-muted-foreground leading-relaxed">
          <strong className="text-foreground">About Kojie.works:</strong> Built and maintained by Guardian Posse, LLC — nuclear decommissioning consultants with backgrounds in radiological engineering, project controls, electrical engineering, and construction management. Every tool is calibrated to the relevant code standard: NEC, NFPA, IRC, AISC, ASME, ASHRAE, IPC, NUREG-1575 (MARSSIM), and 10 CFR 20. kojie@guardianposse.com · Russellville, AR 72802 · <a href="https://calendly.com/cpwe" target="_blank" rel="noopener noreferrer" className="text-primary hover:underline">Schedule a call</a>
        </div>
      </div>
    </div>
  );
}
