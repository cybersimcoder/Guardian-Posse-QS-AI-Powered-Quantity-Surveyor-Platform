/**
 * ProjectControlsHub.tsx — GP × BFS Project Controls Command Center
 *
 * The master hub for all project management and project controls tools.
 * Organizes every PM/PC capability — native GQS tools, Forward Plan Engine,
 * COTS integrations (P6, Cobra, MS Project, EcoSys), and BFS partner workflows.
 *
 * Route: /project-controls-hub
 */

import { Link } from "wouter";
import { motion } from "framer-motion";
import {
  Layers, CalendarCheck, BarChart2, Activity, DollarSign,
  AlertTriangle, Brain, Target, Download, ArrowRight,
  CheckCircle2, Clock, Cpu, FileText, RefreshCw, Package,
  TrendingUp, Zap, Shield, Database, Upload, GitBranch,
  Network, Briefcase, ClipboardList, Star, ChevronRight,
  BarChart, LineChart, PieChart, Workflow, ArrowRightLeft,
  Server, Building2, Users,
} from "lucide-react";

// ── Brand palette ─────────────────────────────────────────────────────────────
const BLUE   = "#3B82F6";
const GOLD   = "#D4FF00";
const EMERALD = "#10B981";
const VIOLET  = "#8B5CF6";
const AMBER   = "#F59E0B";
const ROSE    = "#F43F5E";
const CYAN    = "#06B6D4";
const ORANGE  = "#F97316";

// ── FPE base URL (sibling artifact) ──────────────────────────────────────────
const FPE = "/forward-plan-engine/";

// ── Reusable atoms ────────────────────────────────────────────────────────────
function FadeUp({ children, delay = 0 }: { children: React.ReactNode; delay?: number }) {
  return (
    <motion.div
      initial={{ opacity: 0, y: 18 }}
      whileInView={{ opacity: 1, y: 0 }}
      viewport={{ once: true, margin: "-30px" }}
      transition={{ duration: 0.42, delay }}
    >
      {children}
    </motion.div>
  );
}

function SectionHead({
  icon: Icon, title, why, accent = BLUE,
}: {
  icon: React.ElementType; title: string; why: string; accent?: string;
}) {
  return (
    <div className="flex items-start gap-3 mb-5">
      <div className="w-1 rounded-full mt-1 flex-shrink-0" style={{ background: accent, height: 40 }} />
      <div>
        <div className="flex items-center gap-2 mb-1">
          <Icon className="w-4 h-4" style={{ color: accent }} />
          <h2 className="text-base font-bold text-white tracking-tight">{title}</h2>
        </div>
        <p className="text-sm text-slate-400 leading-relaxed max-w-2xl">{why}</p>
      </div>
    </div>
  );
}

// ── Tool card ─────────────────────────────────────────────────────────────────
interface ToolCardProps {
  icon: React.ElementType;
  title: string;
  desc: string;
  accent: string;
  links: { label: string; path: string; external?: boolean }[];
  badge?: string;
  cots?: string[];
}

function ToolCard({ icon: Icon, title, desc, accent, links, badge, cots }: ToolCardProps) {
  return (
    <div
      className="group relative flex flex-col bg-[#0d1626] rounded-2xl border transition-all duration-200 hover:shadow-lg hover:-translate-y-0.5 overflow-hidden"
      style={{ borderColor: `${accent}25` }}
    >
      {/* top accent bar */}
      <div className="h-0.5 w-full" style={{ background: `linear-gradient(90deg, ${accent}, transparent)` }} />

      <div className="flex-1 p-5">
        {/* header row */}
        <div className="flex items-start justify-between mb-3">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl flex items-center justify-center" style={{ background: `${accent}18` }}>
              <Icon className="w-4 h-4" style={{ color: accent }} />
            </div>
            <h3 className="text-sm font-bold text-white leading-tight">{title}</h3>
          </div>
          {badge && (
            <span className="text-[9px] font-mono px-1.5 py-0.5 rounded-full border"
              style={{ background: `${accent}15`, color: accent, borderColor: `${accent}40` }}>
              {badge}
            </span>
          )}
        </div>

        <p className="text-xs text-slate-400 leading-relaxed mb-3">{desc}</p>

        {/* COTS tags */}
        {cots && cots.length > 0 && (
          <div className="flex flex-wrap gap-1 mb-3">
            {cots.map(c => (
              <span key={c} className="text-[9px] font-mono px-1.5 py-0.5 rounded bg-[#1e2a3a] border border-[#2a3a50] text-slate-300">
                {c}
              </span>
            ))}
          </div>
        )}
      </div>

      {/* links footer */}
      <div className="border-t px-4 py-3 flex flex-wrap gap-x-3 gap-y-1" style={{ borderColor: `${accent}18` }}>
        {links.map(l =>
          l.external ? (
            <a key={l.label} href={l.path}
              className="inline-flex items-center gap-1 text-xs font-medium transition-colors group/link"
              style={{ color: accent }}>
              {l.label}
              <ChevronRight className="w-3 h-3 opacity-0 group-hover/link:opacity-100 transition-opacity" />
            </a>
          ) : (
            <Link key={l.label} href={l.path}
              className="inline-flex items-center gap-1 text-xs font-medium transition-colors group/link"
              style={{ color: accent }}>
              {l.label}
              <ChevronRight className="w-3 h-3 opacity-0 group-hover/link:opacity-100 transition-opacity" />
            </Link>
          )
        )}
      </div>
    </div>
  );
}

// ── COTS row ──────────────────────────────────────────────────────────────────
function CotsRow({
  tool, vendor, formats, reads, writes, notes, color,
}: {
  tool: string; vendor: string; formats: string; reads: boolean; writes: boolean; notes: string; color: string;
}) {
  const Check = () => <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400 mx-auto" />;
  const Dash  = () => <span className="block text-center text-slate-600">—</span>;
  return (
    <tr className="border-t border-[#1e2a3a] hover:bg-[#111827] transition-colors">
      <td className="py-2.5 px-3">
        <div className="font-semibold text-xs text-white">{tool}</div>
        <div className="text-[10px] text-slate-500">{vendor}</div>
      </td>
      <td className="py-2.5 px-3 text-[10px] font-mono text-slate-400">{formats}</td>
      <td className="py-2.5 px-3">{reads ? <Check /> : <Dash />}</td>
      <td className="py-2.5 px-3">{writes ? <Check /> : <Dash />}</td>
      <td className="py-2.5 px-3 text-[10px] text-slate-400 leading-relaxed">{notes}</td>
      <td className="py-2.5 px-3">
        <span className="text-[9px] font-mono px-1.5 py-0.5 rounded border"
          style={{ background: `${color}15`, color, borderColor: `${color}40` }}>
          Supported
        </span>
      </td>
    </tr>
  );
}

// ── Workflow step ─────────────────────────────────────────────────────────────
function WorkflowStep({
  n, title, desc, accent, path, external,
}: {
  n: number; title: string; desc: string; accent: string; path: string; external?: boolean;
}) {
  const Inner = (
    <div className="flex items-start gap-4 group cursor-pointer">
      <div className="w-8 h-8 rounded-full flex items-center justify-center flex-shrink-0 border-2 text-sm font-bold transition-all"
        style={{ borderColor: accent, color: accent, background: `${accent}12` }}>
        {n}
      </div>
      <div className="flex-1 pt-0.5">
        <div className="flex items-center gap-2 mb-0.5">
          <span className="text-sm font-semibold text-white group-hover:underline">{title}</span>
          <ArrowRight className="w-3.5 h-3.5 opacity-0 group-hover:opacity-100 transition-opacity" style={{ color: accent }} />
        </div>
        <p className="text-xs text-slate-400 leading-relaxed">{desc}</p>
      </div>
    </div>
  );
  return external
    ? <a href={path} className="block">{Inner}</a>
    : <Link href={path} className="block">{Inner}</Link>;
}

// ── Main page ─────────────────────────────────────────────────────────────────
export default function ProjectControlsHub() {
  return (
    <div className="min-h-screen bg-[#070B14] text-slate-100 px-5 py-10 font-sans">
      <div className="max-w-7xl mx-auto space-y-14">

        {/* ── Hero ─────────────────────────────────────────────────────────── */}
        <FadeUp>
          <div className="flex items-center gap-2 mb-3">
            <span className="h-2 w-2 rounded-full animate-pulse" style={{ background: BLUE }} />
            <span className="text-[10px] font-mono uppercase tracking-widest" style={{ color: BLUE }}>
              Guardian Posse × BFS Partners · Project Controls Command Center
            </span>
          </div>

          <div className="flex flex-wrap items-end justify-between gap-6 mb-6">
            <div>
              <h1 className="text-4xl font-black text-white mb-2 leading-tight">
                Project Management<br />
                <span style={{ color: BLUE }}>& Controls Hub</span>
              </h1>
              <p className="text-base text-slate-200 font-medium max-w-2xl mb-2">
                One command center for every project controls discipline — schedule, cost, risk, earned value, and field intelligence.
              </p>
              <p className="text-sm text-slate-400 max-w-2xl leading-relaxed">
                Project managers waste hours jumping between disconnected tools —
                P6 for schedule, Cobra for cost, spreadsheets for risk, email for action items.
                This hub connects every tool into a single governed workflow: import from your COTS stack,
                run AI-powered intelligence on top, and produce CRTA-sealed audit evidence automatically.
                Every decision traceable. Every forecast explainable.
              </p>
            </div>

            <div className="flex flex-wrap gap-2">
              {[
                { label: "Oracle Primavera P6",   color: AMBER },
                { label: "Cobra by EcoSys",        color: ORANGE },
                { label: "MS Project",             color: BLUE },
                { label: "EcoSys EPC",             color: CYAN },
                { label: "Primavera Risk Analysis",color: VIOLET },
                { label: "Unifier",               color: EMERALD },
              ].map(b => (
                <span key={b.label}
                  className="text-[10px] font-mono font-semibold px-2.5 py-1 rounded-lg border"
                  style={{ background: `${b.color}12`, color: b.color, borderColor: `${b.color}35` }}>
                  {b.label}
                </span>
              ))}
            </div>
          </div>

          {/* KPI strip */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            {[
              { label: "PM Disciplines",    value: "12",  sub: "fully integrated",      icon: <Briefcase className="w-4 h-4" style={{ color: BLUE }} />,    accent: BLUE },
              { label: "COTS Integrations", value: "6",   sub: "read + write certified", icon: <ArrowRightLeft className="w-4 h-4" style={{ color: AMBER }} />, accent: AMBER },
              { label: "AI Analysis Tools", value: "8",   sub: "probabilistic + NLP",   icon: <Brain className="w-4 h-4" style={{ color: VIOLET }} />,       accent: VIOLET },
              { label: "Audit Ready",       value: "100%",sub: "CRTA-sealed output",    icon: <Shield className="w-4 h-4" style={{ color: EMERALD }} />,     accent: EMERALD },
            ].map(k => (
              <div key={k.label} className="rounded-xl border border-white/8 bg-[#0d1626] px-4 py-3 flex items-center gap-3">
                {k.icon}
                <div>
                  <div className="text-2xl font-black" style={{ color: k.accent }}>{k.value}</div>
                  <div className="text-xs font-semibold text-slate-200">{k.label}</div>
                  <div className="text-[10px] text-slate-500">{k.sub}</div>
                </div>
              </div>
            ))}
          </div>
        </FadeUp>

        {/* ── Core PM Tool Grid ─────────────────────────────────────────────── */}
        <FadeUp delay={0.05}>
          <SectionHead
            icon={Briefcase}
            title="Project Controls Disciplines"
            why="Every project controls function your team needs — organized by discipline, linked to the right tool, with COTS data flowing in automatically."
            accent={BLUE}
          />

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4">

            <ToolCard
              icon={CalendarCheck}
              title="Schedule Intelligence"
              desc="Upload P6 XER or MS Project XML. Run DCMA 14-point health check, look-ahead analysis, and AI pattern detection on your CPM schedule."
              accent={BLUE}
              badge="DCMA 14-pt"
              cots={["P6 XER", "P6 XML", "MPP/XML"]}
              links={[
                { label: "Upload Schedule",  path: "/schedule-snapshot" },
                { label: "Program Dashboard",path: "/program" },
                { label: "FPE Projects",     path: FPE + "projects", external: true },
              ]}
            />

            <ToolCard
              icon={BarChart2}
              title="Earned Value Management"
              desc="Live SPI, CPI, BAC/EAC/ETC. S-curve visualization, variance trend analysis, and EVMS compliance against IPMR formats."
              accent={EMERALD}
              badge="EVMS"
              cots={["Cobra CSV/XML", "EcoSys EPC", "P6 Costs"]}
              links={[
                { label: "EVM Dashboard",    path: FPE + "projects", external: true },
                { label: "Variance Analysis",path: FPE + "projects", external: true },
                { label: "S-Curve View",     path: "/project-data-hub" },
              ]}
            />

            <ToolCard
              icon={Activity}
              title="Monte Carlo Simulation"
              desc="PERT Beta probabilistic risk analysis on your critical path. P10/P50/P80/P90 completion forecasts, cost risk overlays, and confidence bands."
              accent={VIOLET}
              badge="P90 Forecasting"
              cots={["PRA (.db)", "P6 XER", "Excel Risk"]}
              links={[
                { label: "Run Simulation",   path: FPE + "projects", external: true },
                { label: "Forward Plan",     path: FPE + "projects", external: true },
              ]}
            />

            <ToolCard
              icon={DollarSign}
              title="Spend Forensics"
              desc="CDP 7-check clean-data pipeline catches mis-coded costs, duplicate invoices, and forecast anomalies before they hit your Control Account."
              accent={AMBER}
              badge="CDP 7-check"
              cots={["Cobra CSV", "EcoSys API", "SAP export"]}
              links={[
                { label: "Spend Forensics",  path: "/contractor-forensics" },
                { label: "FPE Forensics",    path: FPE + "projects", external: true },
              ]}
            />

            <ToolCard
              icon={AlertTriangle}
              title="Risk Register"
              desc="AI-assisted risk identification and scoring. Probability × impact matrix, Monte Carlo coupling, mitigation tracking, and CRTA-sealed risk posture."
              accent={ROSE}
              badge="AI Assisted"
              cots={["P6 Risk", "PRA", "Excel R/R"]}
              links={[
                { label: "AI Risk Register", path: "/ai-risk-register" },
                { label: "FPE Activities",   path: FPE + "projects", external: true },
              ]}
            />

            <ToolCard
              icon={Target}
              title="Baseline Control"
              desc="Lock, version, and compare cost and schedule baselines. Automated variance alerts when actuals deviate beyond thresholds. Full change-log audit trail."
              accent={CYAN}
              badge="Versioned"
              cots={["P6 Baselines", "Cobra Budgets", "EcoSys CBB"]}
              links={[
                { label: "FPE Baselines",        path: FPE + "projects", external: true },
                { label: "FPE Baseline Compare", path: FPE + "projects", external: true },
              ]}
            />

            <ToolCard
              icon={ClipboardList}
              title="Action Queue"
              desc="Live prioritized remediation queue across EVM, Monte Carlo, variance, and field intelligence. Every action ranked by impact, assigned, and tracked to close."
              accent={ORANGE}
              badge="LIVE"
              cots={["Unifier WF", "JIRA bridge"]}
              links={[
                { label: "Action Queue",     path: FPE + "projects", external: true },
                { label: "Command Log",      path: "/command-log" },
              ]}
            />

            <ToolCard
              icon={LineChart}
              title="Look-Ahead & Forecast"
              desc="3-week and 6-week look-ahead windows, trend-corrected EAC, and AI-powered completion date forecasting with confidence intervals."
              accent={EMERALD}
              badge="AI Forecast"
              cots={["P6 XER", "Cobra CSV"]}
              links={[
                { label: "Forward Plan",     path: FPE + "projects", external: true },
                { label: "Program Dashboard",path: "/program" },
              ]}
            />

            <ToolCard
              icon={Network}
              title="Activity Register"
              desc="Full CPM activity browse, edit, PERT estimates, Pi-harvested field data, and predecessor/successor dependency graph with float and critical-path analysis."
              accent={VIOLET}
              badge="CPM"
              cots={["P6 XER", "P6 XML", "MPP"]}
              links={[
                { label: "Activity Register", path: FPE + "projects", external: true },
                { label: "Interrelations",    path: FPE + "projects", external: true },
              ]}
            />

            <ToolCard
              icon={FileText}
              title="Doc & Contract Intelligence"
              desc="NLP-powered contract clause extraction, obligation tracking, change-order analysis, and regulatory citation mapping across your project document corpus."
              accent={BLUE}
              links={[
                { label: "Doc Intelligence", path: "/doc-intelligence" },
                { label: "Contractor Forensics", path: "/contractor-forensics" },
              ]}
            />

            <ToolCard
              icon={Database}
              title="Project Data Hub"
              desc="Aggregated project master data — WBS structure, control accounts, CAMs, resources, and equipment. Central data dictionary for all downstream tools."
              accent={CYAN}
              cots={["P6 export", "EcoSys data", "Unifier"]}
              links={[
                { label: "Project Data Hub", path: "/project-data-hub" },
                { label: "Site Intelligence",path: "/site-intelligence" },
                { label: "Knowledge Graph",  path: "/knowledge-graph" },
              ]}
            />

            <ToolCard
              icon={Download}
              title="Export Center"
              desc="Produce P6-ready XER, Cobra CSV, Excel IPMR, CDRL packages, and BFS-formatted progress reports from a single export workflow."
              accent={EMERALD}
              badge="CDRL Ready"
              cots={["P6 XER/XML", "Cobra CSV", "Excel IPMR"]}
              links={[
                { label: "FPE Export Center", path: FPE + "projects", external: true },
              ]}
            />
          </div>
        </FadeUp>

        {/* ── COTS Compatibility Matrix ─────────────────────────────────────── */}
        <FadeUp delay={0.08}>
          <SectionHead
            icon={ArrowRightLeft}
            title="COTS Integration Layer"
            why="GP doesn't replace your COTS stack — it reads from it, enriches it with AI, and writes governed outputs back. No rip-and-replace required."
            accent={AMBER}
          />

          <div className="rounded-2xl border border-[#1e2a3a] bg-[#0d1626] overflow-hidden">
            <div className="px-4 py-3 border-b border-[#1e2a3a] flex items-center gap-2">
              <Package className="w-4 h-4 text-amber-400" />
              <span className="text-sm font-semibold text-white">Certified COTS Compatibility</span>
              <span className="ml-auto text-[10px] font-mono text-slate-500">Version-locked data contracts · No vendor lock-in</span>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="bg-[#111827]">
                    <th className="text-left py-2.5 px-3 text-xs font-semibold text-slate-300">Tool</th>
                    <th className="text-left py-2.5 px-3 text-xs font-semibold text-slate-300">Formats</th>
                    <th className="text-center py-2.5 px-3 text-xs font-semibold text-slate-300">Read</th>
                    <th className="text-center py-2.5 px-3 text-xs font-semibold text-slate-300">Write</th>
                    <th className="text-left py-2.5 px-3 text-xs font-semibold text-slate-300">What GP Adds</th>
                    <th className="text-left py-2.5 px-3 text-xs font-semibold text-slate-300">Status</th>
                  </tr>
                </thead>
                <tbody>
                  <CotsRow
                    tool="Oracle Primavera P6" vendor="Oracle / EPPM"
                    formats="XER · XML · P6 Pro export"
                    reads writes
                    notes="Activity-level schedule import → DCMA 14-pt + AI pattern analysis. Write-back: updated durations, float, and forecast dates."
                    color={AMBER}
                  />
                  <CotsRow
                    tool="Cobra" vendor="EcoSys (Hexagon)"
                    formats="CSV · XML · EVMS export"
                    reads writes
                    notes="Control account + CBS cost import → EVM analysis, EAC forecast, CDP 7-check. Write-back: corrected ETC, BAC adjustments."
                    color={ORANGE}
                  />
                  <CotsRow
                    tool="Microsoft Project" vendor="Microsoft 365"
                    formats="MPP · XML · CSV"
                    reads={true} writes={false}
                    notes="Full schedule import via XML export from MS Project 2016+. Activity register, WBS, and resource loading supported."
                    color={BLUE}
                  />
                  <CotsRow
                    tool="EcoSys EPC" vendor="Hexagon"
                    formats="API · CSV export"
                    reads writes
                    notes="Project cost data, forecasts, and change orders via EcoSys export. Forward Plan and variance outputs importable back."
                    color={CYAN}
                  />
                  <CotsRow
                    tool="Primavera Risk Analysis" vendor="Oracle (formerly Pertmaster)"
                    formats="PRA .db · XML risk register"
                    reads={true} writes={false}
                    notes="Risk register import for Monte Carlo seed data. GP runs its own PERT Beta simulation natively on your P6 schedule."
                    color={VIOLET}
                  />
                  <CotsRow
                    tool="Unifier" vendor="Oracle"
                    formats="CSV · API · Workflow export"
                    reads={true} writes={false}
                    notes="Contract, commitment, and change-order data import for forensics, obligation tracking, and compliance mapping."
                    color={EMERALD}
                  />
                </tbody>
              </table>
            </div>
            <div className="px-4 py-3 border-t border-[#1e2a3a] flex flex-wrap gap-4 text-[10px] text-slate-500">
              <span className="flex items-center gap-1"><CheckCircle2 className="w-3 h-3 text-emerald-400" /> Read = GP ingests your COTS data</span>
              <span className="flex items-center gap-1"><CheckCircle2 className="w-3 h-3 text-blue-400" /> Write = GP can export results back to COTS format</span>
              <span className="flex items-center gap-1"><CheckCircle2 className="w-3 h-3 text-amber-400" /> All imports produce CRTA-sealed ingestion receipts</span>
            </div>
          </div>
        </FadeUp>

        {/* ── What GP Adds Beyond COTS ─────────────────────────────────────── */}
        <FadeUp delay={0.1}>
          <SectionHead
            icon={Brain}
            title="What GP Adds Beyond COTS"
            why="Your COTS tools manage data. GP adds intelligence, governance, and proof — the three things COTS alone cannot give you."
            accent={VIOLET}
          />

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
            {[
              {
                icon: Activity,
                title: "Probabilistic Forecasting",
                body: "P6 shows you one deterministic date. GP runs 10,000 Monte Carlo iterations on your CPM schedule and shows you a probability distribution — P10 through P90 — with confidence bands that tell you the real likelihood of hitting your contract date.",
                accent: VIOLET,
              },
              {
                icon: Brain,
                title: "AI Governor on Every Decision",
                body: "SPIH (Schedule Pattern Intelligence Hub) reads historical activity data and flags schedule patterns that correlate with future slippage — before it happens. Every AI recommendation is traceable to its input data and CRTA-sealed.",
                accent: BLUE,
              },
              {
                icon: Shield,
                title: "CRTA-Sealed Audit Trail",
                body: "Every schedule import, EVM calculation, and forecast update generates a CRTA (Compliance Record & Tamper-proof Attestation) receipt. Your audit package is built automatically — no manual evidence collection.",
                accent: EMERALD,
              },
              {
                icon: Cpu,
                title: "SovereignPi Field Intelligence",
                body: "Pi nodes on your job site harvest real-time field conditions — work-face readiness, equipment status, constraint resolution — and feed them directly into your P6 schedule as activity-level intelligence.",
                accent: CYAN,
              },
              {
                icon: TrendingUp,
                title: "Forward Plan (Probabilistic Milestones)",
                body: "Instead of a single milestone date, the Forward Plan shows a fan of probability curves for each contract milestone — the date range where 80% of simulations finish — giving you a defensible basis for schedule recovery planning.",
                accent: AMBER,
              },
              {
                icon: Zap,
                title: "Zapier Evidence Automation",
                body: "Connect any business tool via Zapier — ServiceNow tickets, Procore RFIs, Bluebeam markups — and every event auto-maps to project controls controls and generates a compliance evidence record without manual entry.",
                accent: ORANGE,
              },
            ].map((c, i) => (
              <FadeUp key={c.title} delay={i * 0.04}>
                <div className="h-full bg-[#0d1626] rounded-2xl border p-5 transition-all hover:-translate-y-0.5"
                  style={{ borderColor: `${c.accent}22` }}>
                  <div className="flex items-center gap-2.5 mb-3">
                    <div className="w-8 h-8 rounded-lg flex items-center justify-center" style={{ background: `${c.accent}18` }}>
                      <c.icon className="w-4 h-4" style={{ color: c.accent }} />
                    </div>
                    <h3 className="text-sm font-bold text-white">{c.title}</h3>
                  </div>
                  <p className="text-xs text-slate-400 leading-relaxed">{c.body}</p>
                </div>
              </FadeUp>
            ))}
          </div>
        </FadeUp>

        {/* ── BFS Partner Quick-Start Workflow ─────────────────────────────── */}
        <FadeUp delay={0.1}>
          <SectionHead
            icon={Workflow}
            title="BFS Partner Quick-Start Workflow"
            why="The six steps to get your first project fully controlled in GP — from COTS data import to auditable forward plan in under two hours."
            accent={GOLD}
          />

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="bg-[#0d1626] rounded-2xl border border-[#d4ff0018] p-6 space-y-5">
              {[
                {
                  n: 1, accent: BLUE,
                  title: "Export from P6 + Cobra",
                  desc: "Export your schedule as XER or XML from Primavera P6. Export your CBS/cost data from Cobra as CSV. No special GP plugin required.",
                  path: "/schedule-snapshot",
                },
                {
                  n: 2, accent: EMERALD,
                  title: "Upload & Ingest",
                  desc: "Upload both files to the Schedule Intelligence page. GP parses, validates, and imports — CRTA receipt generated automatically on successful ingest.",
                  path: "/schedule-snapshot",
                },
                {
                  n: 3, accent: VIOLET,
                  title: "Run Schedule Health Check",
                  desc: "DCMA 14-point analysis runs automatically. Fix any logic errors flagged by the AI before proceeding to simulation.",
                  path: "/program",
                },
                {
                  n: 4, accent: AMBER,
                  title: "Run Monte Carlo",
                  desc: "Open your project in Forward Plan Engine. Configure PERT Beta parameters and run 10,000 iterations. Review P50 and P80 completion dates.",
                  path: FPE + "projects",
                  external: true,
                },
                {
                  n: 5, accent: ORANGE,
                  title: "Review Action Queue",
                  desc: "The Action Queue aggregates every warning from schedule health, EVM, variance, and simulation into a ranked list. Work top-to-bottom.",
                  path: FPE + "projects",
                  external: true,
                },
                {
                  n: 6, accent: EMERALD,
                  title: "Export CDRL Package",
                  desc: "Export the Forward Plan, EVM report, and Monte Carlo summary as a BFS-formatted CDRL package — fully CRTA-sealed and audit-ready.",
                  path: FPE + "projects",
                  external: true,
                },
              ].map(s => (
                <WorkflowStep key={s.n} {...s} />
              ))}
            </div>

            {/* right side: linked tools summary */}
            <div className="space-y-4">
              <div className="bg-[#0d1626] rounded-2xl border border-[#1e2a3a] p-5">
                <div className="flex items-center gap-2 mb-3">
                  <Server className="w-4 h-4 text-blue-400" />
                  <span className="text-sm font-semibold text-white">Forward Plan Engine</span>
                  <span className="ml-auto text-[9px] font-mono px-1.5 py-0.5 rounded border border-blue-500/30 bg-blue-500/10 text-blue-300">Sibling App</span>
                </div>
                <p className="text-xs text-slate-400 mb-3 leading-relaxed">
                  The primary project controls analysis suite — Monte Carlo simulation, EVM, Forward Plan milestones, Activity Register, and Spend Forensics. Opens as a separate workspace.
                </p>
                <a href={FPE + "projects"}
                  className="inline-flex items-center gap-1.5 text-xs font-medium text-blue-400 hover:text-blue-300 transition-colors">
                  Open Forward Plan Engine <ArrowRight className="w-3.5 h-3.5" />
                </a>
              </div>

              <div className="bg-[#0d1626] rounded-2xl border border-[#1e2a3a] p-5">
                <div className="flex items-center gap-2 mb-3">
                  <Building2 className="w-4 h-4" style={{ color: GOLD }} />
                  <span className="text-sm font-semibold text-white">BFS Partner Capstone</span>
                  <span className="ml-auto text-[9px] font-mono px-1.5 py-0.5 rounded border" style={{ borderColor: `${GOLD}40`, background: `${GOLD}12`, color: GOLD }}>BFS</span>
                </div>
                <p className="text-xs text-slate-400 mb-3 leading-relaxed">
                  Executive brief covering the full GP × BFS partnership — white-label deployment model, PCM^RTOS integration, field technician workflow, and commercial partnership terms.
                </p>
                <Link href="/bfs-partner-capstone"
                  className="inline-flex items-center gap-1.5 text-xs font-medium hover:opacity-80 transition-opacity" style={{ color: GOLD }}>
                  Open Partner Capstone <ArrowRight className="w-3.5 h-3.5" />
                </Link>
              </div>

              <div className="bg-[#0d1626] rounded-2xl border border-[#1e2a3a] p-5">
                <div className="flex items-center gap-2 mb-3">
                  <Zap className="w-4 h-4 text-orange-400" />
                  <span className="text-sm font-semibold text-white">Zapier Evidence Bridge</span>
                  <span className="ml-auto text-[9px] font-mono px-1.5 py-0.5 rounded border border-orange-500/30 bg-orange-500/10 text-orange-300">Auto-Evidence</span>
                </div>
                <p className="text-xs text-slate-400 mb-3 leading-relaxed">
                  Connect Procore, ServiceNow, Bluebeam, or any Zapier-integrated PM tool. Every event auto-maps to project controls controls and generates CRTA-sealed evidence.
                </p>
                <Link href="/zapier-evidence"
                  className="inline-flex items-center gap-1.5 text-xs font-medium text-orange-400 hover:text-orange-300 transition-colors">
                  Open Evidence Bridge <ArrowRight className="w-3.5 h-3.5" />
                </Link>
              </div>

              <div className="bg-[#0d1626] rounded-2xl border border-[#1e2a3a] p-5">
                <div className="flex items-center gap-2 mb-3">
                  <GitBranch className="w-4 h-4 text-violet-400" />
                  <span className="text-sm font-semibold text-white">AI Governor</span>
                  <span className="ml-auto text-[9px] font-mono px-1.5 py-0.5 rounded border border-violet-500/30 bg-violet-500/10 text-violet-300">SPIH</span>
                </div>
                <p className="text-xs text-slate-400 mb-3 leading-relaxed">
                  Schedule Pattern Intelligence Hub — reads your historical activity data, flags patterns that correlate with future slippage, and feeds governance context into every forward plan decision.
                </p>
                <Link href="/ai-governer"
                  className="inline-flex items-center gap-1.5 text-xs font-medium text-violet-400 hover:text-violet-300 transition-colors">
                  Open AI Governor <ArrowRight className="w-3.5 h-3.5" />
                </Link>
              </div>
            </div>
          </div>
        </FadeUp>

        {/* ── Innovation Zone ───────────────────────────────────────────────── */}
        <FadeUp delay={0.1}>
          <div className="rounded-2xl border p-7" style={{ borderColor: `${GOLD}25`, background: "linear-gradient(135deg, #0a0f1a 0%, #0d1a0f 100%)" }}>
            <div className="flex items-center gap-2 mb-1">
              <Star className="w-4 h-4" style={{ color: GOLD }} />
              <span className="text-[10px] font-mono uppercase tracking-widest" style={{ color: GOLD }}>
                BFS Innovation Zone
              </span>
            </div>
            <h2 className="text-xl font-bold text-white mb-2">Built for Your Partners' Workflows</h2>
            <p className="text-sm text-slate-400 max-w-3xl mb-6 leading-relaxed">
              GP's project controls layer was co-designed with the needs of large capital project owners in mind —
              multi-project portfolios, stringent CDRL obligations, regulatory audit trails, and field-to-office data flow.
              The features below represent GP capabilities that go beyond what any single COTS tool can offer.
            </p>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-5">
              {[
                {
                  title: "Sovereign Field Intelligence",
                  body: "Pi nodes at the work face capture real-time conditions — readiness, constraints, equipment availability — and feed directly into your P6 schedule as activity-level data, updated automatically.",
                  icon: Cpu, accent: CYAN,
                  link: { label: "SovereignPi", path: FPE + "upgrades", external: true },
                },
                {
                  title: "Probabilistic Contract Finish",
                  body: "Move beyond the BCWS baseline. Get a probability fan showing where your contract finish date sits relative to the P50, P80, and P90 from your Monte Carlo — updated every time you re-baseline or add actuals.",
                  icon: LineChart, accent: VIOLET,
                  link: { label: "Forward Plan Engine", path: FPE + "projects", external: true },
                },
                {
                  title: "Auto-Generated CDRL Packages",
                  body: "Every GP output — Forward Plan, EVM summary, schedule health check, Monte Carlo report — can be packaged as a BFS-formatted CDRL deliverable with CRTA-sealed provenance, exportable in one click.",
                  icon: Package, accent: GOLD,
                  link: { label: "Export Center", path: FPE + "projects", external: true },
                },
              ].map(c => (
                <div key={c.title} className="bg-[#0d1626]/60 rounded-xl border border-[#1e2a3a] p-5">
                  <div className="flex items-center gap-2 mb-3">
                    <c.icon className="w-4 h-4" style={{ color: c.accent }} />
                    <span className="text-sm font-bold text-white">{c.title}</span>
                  </div>
                  <p className="text-xs text-slate-400 leading-relaxed mb-3">{c.body}</p>
                  {c.link.external ? (
                    <a href={c.link.path}
                      className="inline-flex items-center gap-1.5 text-xs font-medium transition-colors"
                      style={{ color: c.accent }}>
                      {c.link.label} <ArrowRight className="w-3 h-3" />
                    </a>
                  ) : (
                    <Link href={c.link.path}
                      className="inline-flex items-center gap-1.5 text-xs font-medium transition-colors"
                      style={{ color: c.accent }}>
                      {c.link.label} <ArrowRight className="w-3 h-3" />
                    </Link>
                  )}
                </div>
              ))}
            </div>
          </div>
        </FadeUp>

      </div>
    </div>
  );
}
