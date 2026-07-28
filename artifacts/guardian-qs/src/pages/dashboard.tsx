import { useState } from "react";
import { useQuery, useQueryClient, useMutation } from "@tanstack/react-query";
import SiteMeta from "@/components/SiteMeta";
import { Link, useLocation } from "wouter";
import {
  Plus, HardHat, Camera, CheckCircle2, ArrowRight, Trash2,
  AlertTriangle, Brain, FolderOpen, Upload, Wifi, Shield,
  Zap, FileText, Atom, Building2, Droplets, Code2, FactoryIcon,
  Gauge, Cog, ExternalLink, Server, Network, TrendingUp, Cpu, Rocket, Settings,
  ChevronDown,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Progress } from "@/components/ui/progress";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from "@/components/ui/dialog";
import { NewProjectModal } from "@/components/NewProjectModal";
import { useAuth } from "@/lib/authContext";
import { getApiBase, apiHeaders } from "@/lib/api";
import { NucleusStatus } from "@/components/NucleusStatus";
import { NucleusCodecPanel } from "@/components/NucleusCodecPanel";
import KevAlertBanner from "@/components/KevAlertBanner";

const API_BASE = getApiBase();
const KNOWLEDGE_BANK_KEY = "kojie_knowledge_bank";
const KOJIE_BASE = `${window.location.origin}/kojie-tools`;
const AUTOSPEC_BASE = `${window.location.origin}/kojie-tools`;

const AUTOSPEC_TOOLS = [
  { key: "sil-pfd",             label: "SIL / PFD",            iconColor: "text-red-400",    iconBg: "bg-red-400/10",    tools: ["ISA-61511 SIL Levels", "PFDavg Architectures", "HFT Constraint Check"] },
  { key: "lopa",                label: "LOPA",                  iconColor: "text-orange-400", iconBg: "bg-orange-400/10", tools: ["IPL Credits", "Required SIF PFD", "TMEF Targets"] },
  { key: "haz-area-class",      label: "Hazardous Area",        iconColor: "text-yellow-400", iconBg: "bg-yellow-400/10", tools: ["NEC 505 Zone/Division", "IEC 60079", "API RP 505"] },
  { key: "psm-applicability",   label: "PSM / RMP",             iconColor: "text-amber-400",  iconBg: "bg-amber-400/10",  tools: ["OSHA 29 CFR 1910.119", "EPA 40 CFR 68", "HHC Thresholds"] },
  { key: "vfd-sizer",           label: "VFD Sizer",             iconColor: "text-blue-400",   iconBg: "bg-blue-400/10",   tools: ["Drive Sizing", "NEMA MG-1", "IE Efficiency"] },
  { key: "alarm-rationalization",label: "Alarm Management",     iconColor: "text-sky-400",    iconBg: "bg-sky-400/10",    tools: ["ISA-18.2 / IEC 62682", "Priority Matrix", "Nuisance Filter"] },
  { key: "robot-safety-distance",label: "Robot Safety",         iconColor: "text-violet-400", iconBg: "bg-violet-400/10", tools: ["ISO 13855 Safety Dist.", "ISO/TS 15066 Cobot", "PFL Limits"] },
  { key: "pid-tuning",          label: "PID Tuning",            iconColor: "text-emerald-400",iconBg: "bg-emerald-400/10",tools: ["IMC / Ziegler-Nichols", "Cohen-Coon", "Loop Response"] },
];

const CYBER_GOV_TOOLS = [
  { key: "nist-csf-assessment",    label: "NIST CSF 2.0",         color: "text-purple-400", bg: "bg-purple-400/10", regs: ["6 Functions · 22 Categories", "Tiers 1–4 · AI Governance", "EO 14028 / CISA Target T4"] },
  { key: "iec62443-sl-assessor",   label: "IEC 62443 SL",          color: "text-blue-400",   bg: "bg-blue-400/10",   regs: ["7 Foundational Requirements", "Zone/Conduit SL Gap", "Nuclear CDAs · SCADA · DCS"] },
  { key: "nist-ai-rmf",            label: "NIST AI RMF",           color: "text-cyan-400",   bg: "bg-cyan-400/10",   regs: ["Govern · Map · Measure · Manage", "EU AI Act Risk Class", "ISO 42001 · EO 14110"] },
  { key: "nuclear-cyber-screener", label: "10 CFR 73.54 CDA",      color: "text-orange-400", bg: "bg-orange-400/10", regs: ["7-Question CDA Determination", "Security Level 1–4", "NRC RG 5.71 · NEI 08-09 Rev 6"] },
  { key: "nist-800-171",           label: "NIST 800-171",          color: "text-emerald-400",bg: "bg-emerald-400/10",regs: ["110 Requirements · 14 Families", "CMMC Level 2 Readiness", "CUI Protection"] },
  { key: "cvss-calculator",        label: "CVSS v3.1",             color: "text-red-400",    bg: "bg-red-400/10",    regs: ["NVD Base Score", "AV·AC·PR·UI·CIA", "Tenable / Qualys Vector"] },
];

const DISCIPLINES = [
  { key: "nuclear",           label: "Nuclear D&D",         icon: Atom,        iconBg: "bg-primary/10",      iconColor: "text-primary",      tools: ["DCGL Calculator", "WRS / Sign Test", "Waste Classification"] },
  { key: "electrical",        label: "Electrical & I&C",    icon: Zap,         iconBg: "bg-yellow-400/10",   iconColor: "text-yellow-400",   tools: ["Arc Flash Calc", "NEC Wire Sizing", "Motor Circuit"] },
  { key: "civil",             label: "Civil & Structural",  icon: Building2,   iconBg: "bg-blue-400/10",     iconColor: "text-blue-400",     tools: ["Beam Deflection", "Seismic Load Factor", "Retaining Wall"] },
  { key: "ogp",               label: "Oil, Gas & Process",  icon: Droplets,    iconBg: "bg-orange-400/10",   iconColor: "text-orange-400",   tools: ["DP Flow", "PSV Sizing API 520", "API Gravity / Z-Factor"] },
  { key: "mechanical",        label: "Mechanical Eng.",     icon: Cog,         iconBg: "bg-slate-400/10",    iconColor: "text-slate-400",    tools: ["Pump Head & BHP", "Fan & Blower Sizing", "Heat Exchanger ΔT"] },
  { key: "datacenter",        label: "Data Center",         icon: Server,      iconBg: "bg-cyan-400/10",     iconColor: "text-cyan-400",     tools: ["PUE Calculator", "UPS Runtime", "Cooling Load Calc"] },
  { key: "project-controls",  label: "Project Controls",    icon: TrendingUp,  iconBg: "bg-blue-500/10",     iconColor: "text-blue-400",     tools: ["EVM / TCPI / EAC", "CPM Float", "S-Curve"] },
  { key: "software",          label: "Software & DevOps",   icon: Code2,       iconBg: "bg-violet-400/10",   iconColor: "text-violet-400",   tools: ["DORA Metrics", "SLA / Uptime", "Sprint Velocity"] },
  { key: "industrial-eng",    label: "Industrial Eng.",     icon: FactoryIcon, iconBg: "bg-lime-400/10",     iconColor: "text-lime-400",     tools: ["OEE Calculator", "Takt Time", "MTBF / MTTR"] },
  { key: "scada-ctrl",        label: "SCADA & Controls",    icon: Gauge,       iconBg: "bg-sky-400/10",      iconColor: "text-sky-400",      tools: ["PID Tuning (IMC/ZN)", "SCADA Tag BW", "Control Loop"] },
  { key: "automation",        label: "Automation",          icon: Cpu,         iconBg: "bg-amber-400/10",    iconColor: "text-amber-400",    tools: ["PLC I/O BOM", "4-20 mA Loop", "RTD · Thermocouple"] },
  { key: "computer",          label: "Network & Electronics", icon: Network,   iconBg: "bg-indigo-400/10",   iconColor: "text-indigo-400",   tools: ["Subnet / VLSM", "TCP Throughput", "Wi-Fi Path Loss"] },
  { key: "cybersecurity",     label: "Cybersecurity",       icon: Shield,      iconBg: "bg-emerald-500/10",  iconColor: "text-emerald-400",  tools: ["NIST CSF 2.0", "IEC 62443 SL", "AI RMF / 73.54"] },
  { key: "innovation-forge",  label: "Innovation Forge",    icon: Rocket,      iconBg: "bg-indigo-500/10",   iconColor: "text-indigo-400",   tools: ["Meta-Prompt Builder", "Tech Stack Advisor", "GPCybersecurity"] },
];

export default function Dashboard() {
  const queryClient = useQueryClient();
  const [, navigate] = useLocation();
  const [showNewProject, setShowNewProject] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<{ id: number; name: string } | null>(null);
  const { userEmail } = useAuth();

  const hasKnowledge = !!localStorage.getItem(KNOWLEDGE_BANK_KEY);

  const { data: projects = [], isLoading, isError } = useQuery<any[]>({
    queryKey: ["/api/projects", userEmail],
    queryFn: async () => {
      const res = await fetch(`${API_BASE}/api/projects`, {
        headers: apiHeaders(),
      });
      if (!res.ok) throw new Error("Failed to load projects");
      return res.json();
    },
    enabled: !!userEmail,
    retry: false,
  });

  const deleteMutation = useMutation({
    mutationFn: async (id: number) => {
      const res = await fetch(`${API_BASE}/api/projects/${id}`, {
        method: "DELETE",
        headers: apiHeaders(),
      });
      if (!res.ok) throw new Error("Delete failed");
      return res.json();
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/projects", userEmail] });
      setDeleteTarget(null);
    },
  });

  const handleProjectCreated = () => {
    queryClient.invalidateQueries({ queryKey: ["/api/projects", userEmail] });
  };

  const demoMutation = useMutation({
    mutationFn: async () => {
      const res = await fetch(`${API_BASE}/api/demo/seed`, {
        method:  "POST",
        headers: { ...apiHeaders(), "Content-Type": "application/json" },
        body:    JSON.stringify({ email: userEmail }),
      });
      if (!res.ok) throw new Error("seed_failed");
      return (await res.json()) as { projectId: number; existed: boolean };
    },
    onSuccess: ({ projectId }) => {
      navigate(`/projects/${projectId}`);
    },
  });

  return (
    <>
      <SiteMeta
        title="Guardian QS — MARSSIM Final Status Survey & Nuclear D&D Project Management"
        description="Guardian QS is the only purpose-built MARSSIM Final Status Survey (FSS) management platform with multi-agent AI verification, built on a typed domain ontology that maps lifecycle phases, engineering roles, and field-readiness onto 274 audited calculators. Manages DCGL compliance, ALARA dose tracking, photo documentation, progress claims, license termination plans, and risk registers for NRC-regulated decommissioning projects under 10 CFR 20.1402."
        keywords="MARSSIM FSS software, nuclear decommissioning project management, DCGL compliance tracking, NUREG-1575, 10 CFR 20.1402, license termination plan, ALARA dose tracking, NRC licence termination, multi-agent AI verification"
        path="/"
        jsonLd={[
          {
            "@context": "https://schema.org",
            "@type": "SoftwareApplication",
            "name": "Guardian QS",
            "applicationCategory": "BusinessApplication",
            "operatingSystem": "Web",
            "url": "https://kojie.works/guardian-qs/",
            "description": "AI-powered nuclear decommissioning project management with MARSSIM FSS, DCGL compliance, ALARA dose tracking, license termination, and 4-agent AI consensus verification.",
            "publisher": {
              "@type": "Organization",
              "name": "Guardian Posse, LLC",
              "url": "https://kojie.works",
            },
            "offers": { "@type": "Offer", "price": "0", "priceCurrency": "USD", "description": "Free tier available" },
          },
          {
            "@context": "https://schema.org",
            "@type": "WebSite",
            "name": "Guardian QS — Verified AI Systems",
            "url": "https://kojie.works/guardian-qs/",
            "publisher": { "@type": "Organization", "name": "Guardian Posse, LLC" },
          },
        ]}
      />
    <div className="space-y-8 animate-in fade-in duration-500">
      {/* Partner-facing entry: links to the Intelligence Layer showcase */}
      <Link
        href="/intelligence"
        data-testid="dashboard-intelligence-cta"
        className="block rounded-2xl border border-[#FFB800]/30 bg-gradient-to-br from-[#FFB800]/6 via-transparent to-primary/5 px-6 py-5 hover:border-[#FFB800]/55 transition-colors group"
      >
        <div className="flex items-center justify-between gap-4 flex-wrap">
          <div>
            <div className="text-[10px] tracking-[0.2em] text-[#FFB800] mb-1.5">GUARDIAN POSSE™ · NUCLEAR D&amp;D INTELLIGENCE LAYER</div>
            <div className="font-display text-xl text-foreground">
              Engineering reports you can <em className="text-[#FFB800] not-italic">prove</em>, not just print.
            </div>
            <div className="text-xs text-muted-foreground mt-1">
              4× AI consensus · sha256 receipts · 24/7 reg monitor · 263 calculators · 30+ regulations
            </div>
          </div>
          <div className="text-sm font-mono text-primary group-hover:translate-x-1 transition-transform">
            See how it works →
          </div>
        </div>
      </Link>

      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="text-3xl font-display font-bold text-foreground">Active Projects</h1>
          <p className="text-muted-foreground mt-1">
            Kojie command center — nuclear D&D project management and gateway to 263 free engineering calculators across 22 domains.
          </p>
        </div>
        <div className="flex items-center gap-3">
          {hasKnowledge && (
            <div
              className="flex items-center gap-1.5 px-3 py-2 rounded-xl bg-primary/10 border border-primary/30 text-xs text-primary font-mono cursor-pointer"
              onClick={() => setShowNewProject(true)}
            >
              <Brain className="w-3.5 h-3.5" />
              Knowledge Ready
            </div>
          )}
          {/* Primary CTA — always visible so users immediately see the
             drill-down entry point, even before any projects exist or when
             the projects fetch errors out. Big, branded, top-right. */}
          <Button
            size="lg"
            data-testid="dashboard-start-project"
            className="bg-primary text-primary-foreground hover:bg-primary/90 font-bold tracking-wide shadow-lg shadow-primary/30 px-5 py-6 text-sm sm:text-base"
            onClick={() => setShowNewProject(true)}
          >
            <Plus className="w-5 h-5 mr-2" />
            START A PROJECT
          </Button>
        </div>
      </div>

      {/* ── MARSSIM / MARSAME Quick Access ─────────────────────────────────────
           Pinned above everything — so the daily workflow is one click away.
           Pulls the first project ID once loaded; falls back to /projects. */}
      {(() => {
        const firstId = !isLoading && projects.length > 0 ? (projects[0] as any).id : null;
        const marssimHref = firstId ? `/projects/${firstId}/marssim?tab=marssim` : "/projects";
        const marsameHref = firstId ? `/projects/${firstId}/marssim?tab=marsame` : "/projects";
        return (
          <div className="flex flex-col sm:flex-row gap-3">
            <Link
              href={marssimHref}
              className="flex-1 flex items-center gap-4 px-5 py-4 rounded-2xl border border-cyan-500/40 bg-cyan-500/8 hover:bg-cyan-500/15 hover:border-cyan-400/60 transition-all group"
            >
              <div className="w-10 h-10 rounded-xl bg-cyan-500/15 border border-cyan-500/30 flex items-center justify-center shrink-0">
                <HardHat className="w-5 h-5 text-cyan-400" />
              </div>
              <div className="flex-1 min-w-0">
                <div className="text-sm font-bold text-cyan-300 font-mono tracking-wide">MARSSIM Survey</div>
                <div className="text-[11px] text-muted-foreground/70 mt-0.5">Final Status Survey · NRC NUREG-1575 · WRS / Sign Test</div>
              </div>
              <ArrowRight className="w-4 h-4 text-cyan-400/50 group-hover:text-cyan-400 group-hover:translate-x-0.5 transition-all shrink-0" />
            </Link>

            <Link
              href={marsameHref}
              className="flex-1 flex items-center gap-4 px-5 py-4 rounded-2xl border border-emerald-500/40 bg-emerald-500/8 hover:bg-emerald-500/15 hover:border-emerald-400/60 transition-all group"
            >
              <div className="w-10 h-10 rounded-xl bg-emerald-500/15 border border-emerald-500/30 flex items-center justify-center shrink-0">
                <CheckCircle2 className="w-5 h-5 text-emerald-400" />
              </div>
              <div className="flex-1 min-w-0">
                <div className="text-sm font-bold text-emerald-300 font-mono tracking-wide">MARSAME Planner</div>
                <div className="text-[11px] text-muted-foreground/70 mt-0.5">Equipment / Materials Release · NUREG-1575 Supplement</div>
              </div>
              <ArrowRight className="w-4 h-4 text-emerald-400/50 group-hover:text-emerald-400 group-hover:translate-x-0.5 transition-all shrink-0" />
            </Link>
          </div>
        );
      })()}

      {/* Nucleus Codec — encoder/decoder liveness indicator + live demo (S-07, DE.CM-1) */}
      <div className="space-y-3 mb-4">
        <NucleusStatus />
        <NucleusCodecPanel />
      </div>

      {/* gpcybersecurity.com Hot Relay — CISA KEV live threat feed (FAM-KEV) */}
      <div className="mb-4">
        <KevAlertBanner />
      </div>

      {isLoading ? (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-6">
          {[1, 2, 3].map((i) => (
            <div key={i} className="h-64 bg-card rounded-2xl animate-pulse" />
          ))}
        </div>
      ) : isError ? (
        <div className="flex flex-col items-center justify-center py-24 text-center gap-4">
          <div className="w-14 h-14 rounded-2xl bg-destructive/10 flex items-center justify-center">
            <AlertTriangle className="w-7 h-7 text-destructive" />
          </div>
          <p className="text-muted-foreground text-sm max-w-md">
            Could not load your project list. Refresh to retry — or use{" "}
            <span className="text-primary font-semibold">Start a Project</span>{" "}
            above to begin a new one right now.
          </p>
        </div>
      ) : projects.length === 0 ? (
        <EmptyState
          onNewProject={() => setShowNewProject(true)}
          onExploreDemo={() => demoMutation.mutate()}
          isDemoLoading={demoMutation.isPending}
          userEmail={userEmail}
        />
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-6">
          {projects.map((project: any) => (
            <div key={project.id} className="relative group">
              <Link href={`/projects/${project.id}`} className="block">
                <Card className="glass-panel border-border/50 hover:border-primary/50 transition-all duration-300 hover:-translate-y-1 hover:shadow-xl hover:shadow-primary/10 overflow-hidden relative h-full flex flex-col">
                  <div className="absolute top-0 left-0 w-full h-1 bg-gradient-to-r from-[#FFB800] via-primary to-cyan-500 opacity-75 group-hover:opacity-100 transition-opacity" />
                  <CardContent className="p-6 flex-1 flex flex-col">
                    <div className="flex justify-between items-start mb-4">
                      <div className="p-3 bg-muted rounded-xl">
                        <HardHat className="w-6 h-6 text-primary" />
                      </div>
                      <Badge
                        variant={project.status === "active" ? "default" : "secondary"}
                        className={project.status === "active"
                          ? "bg-emerald-500/15 text-emerald-400 border-emerald-500/30"
                          : "bg-primary/10 text-primary border-primary/20"}
                      >
                        {project.status.toUpperCase()}
                      </Badge>
                    </div>

                    <h3 className="text-xl font-bold text-foreground mb-1 group-hover:text-primary transition-colors">
                      {project.name}
                    </h3>
                    <p className="text-sm text-muted-foreground mb-6 flex-1">{project.clientName}</p>

                    <div className="grid grid-cols-2 gap-4 mb-6 p-4 bg-background/50 rounded-xl border border-border/50">
                      <div>
                        <p className="text-xs text-muted-foreground uppercase tracking-wider mb-1 flex items-center gap-1">
                          <Camera className="w-3 h-3" /> Photos
                        </p>
                        <p className="text-lg font-mono text-foreground">
                          {(project.photoCount ?? 0).toLocaleString()}
                        </p>
                      </div>
                      <div>
                        <p className="text-xs text-muted-foreground uppercase tracking-wider mb-1 flex items-center gap-1">
                          <CheckCircle2 className="w-3 h-3" /> Progress
                        </p>
                        <p className="text-lg font-mono text-foreground">{project.overallCompletion ?? 0}%</p>
                      </div>
                    </div>

                    <div className="space-y-2">
                      <div className="flex justify-between text-xs text-muted-foreground">
                        <span>Overall Completion</span>
                        <span className="font-mono text-primary">{project.overallCompletion ?? 0}%</span>
                      </div>
                      <Progress value={project.overallCompletion ?? 0} className="h-1.5" />
                    </div>
                  </CardContent>
                </Card>
              </Link>

              <button
                onClick={(e) => {
                  e.preventDefault();
                  e.stopPropagation();
                  setDeleteTarget({ id: project.id, name: project.name });
                }}
                className="absolute top-3 right-3 w-8 h-8 rounded-lg bg-destructive/10 border border-destructive/20 text-destructive flex items-center justify-center opacity-0 group-hover:opacity-100 transition-all duration-200 hover:bg-destructive hover:text-white z-10 shadow-md"
                title="Delete project"
              >
                <Trash2 className="w-3.5 h-3.5" />
              </button>
            </div>
          ))}

          <button
            onClick={() => setShowNewProject(true)}
            className="group border-2 border-dashed border-border hover:border-primary/40 rounded-2xl p-6 flex flex-col items-center justify-center gap-3 transition-all duration-300 hover:bg-primary/5 min-h-[200px]"
          >
            <div className="w-12 h-12 rounded-xl border-2 border-dashed border-border group-hover:border-primary/40 flex items-center justify-center transition-all duration-300">
              <Plus className="w-6 h-6 text-muted-foreground group-hover:text-primary transition-colors" />
            </div>
            <div className="text-center">
              <p className="text-sm font-bold text-muted-foreground group-hover:text-foreground transition-colors">
                Add New Project
              </p>
              <p className="text-xs text-muted-foreground/60 mt-1">AI-assisted configuration</p>
              {hasKnowledge && (
                <p className="text-xs text-primary mt-1 font-mono">Knowledge Bank ready</p>
              )}
            </div>
          </button>
        </div>
      )}

      {/* ── Nuclear Decommissioning — Primary Vertical ─────────────────────── */}
      <CollapsibleSection
        storageKey="dashboard.section.nuclear-decom"
        titleNode={
          <div className="flex items-center gap-3">
            <div className="w-7 h-7 rounded-lg bg-primary/10 border border-primary/30 flex items-center justify-center shrink-0">
              <Atom className="w-4 h-4 text-primary" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h2 className="text-xl font-display font-bold text-foreground">Nuclear Decommissioning</h2>
                <span className="text-[9px] font-mono uppercase tracking-widest border border-primary/40 bg-primary/10 text-primary px-2 py-0.5 rounded-full">Primary Vertical</span>
              </div>
            </div>
          </div>
        }
        subtitleNode={<p className="text-xs text-muted-foreground mt-0.5 font-mono">MARSSIM · 10 CFR 50/61 · NRC · DOE O 461.1C — full decommissioning workflow suite</p>}
        rightSlot={(
          <a
            href={`${KOJIE_BASE}/#nuclear-vertical`}
            className="text-xs text-primary hover:underline font-mono flex items-center gap-1"
            onClick={(e) => e.stopPropagation()}
          >
            All nuclear tools <ExternalLink className="w-3 h-3" />
          </a>
        )}
      >
        {/* Stage workflow */}
        <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-5 gap-2 mb-4">
          {[
            {
              stage: "01", label: "Survey Plan", color: "text-cyan-400", border: "border-cyan-500/30", bg: "bg-cyan-500/5",
              tools: ["MARSSIM WRS / Sign Test", "Sample Size Calc", "Scan Grid Planner", "Contamination Mapper"],
              slugs: ["wrs-calculator", "sample-size-calculator", "scan-planner", "contamination-mapper"],
            },
            {
              stage: "02", label: "Dose Assessment", color: "text-yellow-400", border: "border-yellow-500/30", bg: "bg-yellow-500/5",
              tools: ["ALARA Dose Budget", "MDA / MDC Calc", "Dose Rate & Stay Time", "Air Sample Calc"],
              slugs: ["alara-dose-budget", "mda-calculator", "dose-rate-stay-time", "air-sample-calculator"],
            },
            {
              stage: "03", label: "Characterization", color: "text-orange-400", border: "border-orange-500/30", bg: "bg-orange-500/5",
              tools: ["DCGL Calculator", "Waste Classification", "NuDat Nuclear Data", "Volumetric Activation"],
              slugs: ["dcgl-calculator", "waste-classification", "nudat-lookup", "volumetric-activation-estimator"],
            },
            {
              stage: "04", label: "D&D Execution", color: "text-rose-400", border: "border-rose-500/30", bg: "bg-rose-500/5",
              tools: ["Cutting & Segmentation", "Laser Decon Feasibility", "Lead-on-Pipe Shielding", "Cask Decay Heat"],
              slugs: ["cutting-segmentation-selector", "laser-decon-feasibility", "lead-on-pipe-calculator", "cask-decay-heat-thermal"],
            },
            {
              stage: "05", label: "Close-out", color: "text-violet-400", border: "border-violet-500/30", bg: "bg-violet-500/5",
              tools: ["Transport Index Calc", "Decom Cost Estimate", "50.59 Change Screener", "Groundwater Dose"],
              slugs: ["transport-index-calculator", "decom-cost-estimate", "cfr-5059-screener", "groundwater-dose-model"],
            },
          ].map((s) => (
            <div key={s.stage} className={`rounded-xl border ${s.border} ${s.bg} p-3 flex flex-col gap-2`}>
              <div className="flex items-center gap-1.5 mb-1">
                <span className={`text-[8px] font-mono font-bold ${s.color} border border-current/30 rounded px-1 py-0.5`}>{s.stage}</span>
                <span className={`text-[9px] font-bold ${s.color} uppercase tracking-widest`}>{s.label}</span>
              </div>
              <div className="space-y-1">
                {s.tools.map((t, i) => (
                  <a
                    key={t}
                    href={`${KOJIE_BASE}/${s.slugs[i]}`}
                    className="block text-[9px] text-muted-foreground/60 hover:text-foreground transition-colors"
                  >
                    › {t}
                  </a>
                ))}
              </div>
            </div>
          ))}
        </div>

        {/* Project-level modules */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 mb-3">
          {[
            { label: "PSDAR Builder",       href: "/psdar-builder",         desc: "Post-Shutdown Decom. Activity Report — full NRC submittal package", color: "text-primary", bg: "bg-primary/5", border: "border-primary/30" },
            { label: "MARSSIM Survey",      href: "/projects",              desc: "AI-assisted final status survey in a live project workspace", color: "text-cyan-400", bg: "bg-cyan-500/5", border: "border-cyan-500/30" },
            { label: "ALARA Dashboard",     href: "/projects",              desc: "Per-task collective dose budgeting, AL-1/AL-2 trigger alerts", color: "text-yellow-400", bg: "bg-yellow-500/5", border: "border-yellow-500/30" },
            { label: "NRC Compliance",      href: "/nrc-compliance-review", desc: "10 CFR 50 App. B · 10 CFR 61 · RG 8.29 compliance review", color: "text-orange-400", bg: "bg-orange-500/5", border: "border-orange-500/30" },
          ].map((m) => (
            <Link
              key={m.label}
              href={m.href}
              className={`group p-3 rounded-xl border ${m.border} ${m.bg} hover:opacity-90 transition-opacity flex flex-col gap-1.5`}
            >
              <span className={`text-[10px] font-bold font-mono ${m.color} uppercase tracking-wide`}>{m.label}</span>
              <span className="text-[9px] text-muted-foreground/60 leading-snug">{m.desc}</span>
              <span className={`text-[9px] font-mono mt-auto ${m.color} opacity-50 group-hover:opacity-100 transition-opacity`}>Open →</span>
            </Link>
          ))}
        </div>

        {/* VeriGate audit chain links */}
        <div className="grid sm:grid-cols-2 gap-2">
          <a
            href="/guardianposse-grid/nuclear-telemetry"
            className="flex items-center gap-3 p-3 rounded-xl border border-primary/20 bg-primary/5 hover:bg-primary/10 transition-colors"
          >
            <div className="w-8 h-8 rounded-lg bg-primary/10 border border-primary/20 flex items-center justify-center shrink-0">
              <Zap className="w-4 h-4 text-primary" />
            </div>
            <div className="flex-1 min-w-0">
              <div className="flex items-center gap-2">
                <div className="text-xs font-bold text-foreground">VeriGate Live Chain Feed</div>
                <span className="text-[8px] font-mono font-bold px-1 py-0.5 rounded bg-primary/20 text-primary uppercase tracking-wide">Live</span>
              </div>
              <div className="text-[10px] text-muted-foreground/60 font-mono">Real anchor endpoint · FSS bundle export · Gap A/B chain</div>
            </div>
            <ExternalLink className="w-3.5 h-3.5 text-muted-foreground/40 shrink-0" />
          </a>
          <a
            href="/guardianposse-grid/verigate-first-use-case"
            className="flex items-center gap-3 p-3 rounded-xl border border-border bg-muted/5 hover:bg-muted/10 transition-colors"
          >
            <div className="w-8 h-8 rounded-lg bg-muted/10 border border-border flex items-center justify-center shrink-0">
              <Shield className="w-4 h-4 text-muted-foreground/60" />
            </div>
            <div className="flex-1 min-w-0">
              <div className="text-xs font-bold text-foreground">VeriGate Nuclear Testbed</div>
              <div className="text-[10px] text-muted-foreground/60 font-mono">Session continuity proofs · MARSSIM co-location · Gap A &amp; B</div>
            </div>
            <ExternalLink className="w-3.5 h-3.5 text-muted-foreground/40 shrink-0" />
          </a>
        </div>
      </CollapsibleSection>

      {/* Discipline Quick Start — collapsed by default to keep the post-login
          view focused on Active Projects. Operators who want to jump into a
          calculator catalog can expand; the preference is persisted in
          localStorage so it sticks across visits. */}
      <CollapsibleSection
        storageKey="dashboard.section.disciplines"
        titleNode={<h2 className="text-xl font-display font-bold text-foreground">Engineering Quick Start</h2>}
        subtitleNode={<p className="text-xs text-muted-foreground mt-0.5 font-mono">263 free calculators across 22 engineering domains — click any card to open that category</p>}
        rightSlot={(
          <a
            href={KOJIE_BASE}
            className="text-xs text-primary hover:underline font-mono flex items-center gap-1"
            onClick={(e) => e.stopPropagation()}
          >
            All tools <ExternalLink className="w-3 h-3" />
          </a>
        )}
      >
        <div className="grid grid-cols-2 sm:grid-cols-4 xl:grid-cols-7 gap-2">
          {DISCIPLINES.map(d => (
            <a
              key={d.key}
              href={`${KOJIE_BASE}/#${d.key}`}
              className="group p-3 rounded-xl border border-border/50 hover:border-primary/30 bg-card hover:bg-primary/5 transition-all duration-200 flex flex-col gap-2"
            >
              <div className="flex items-center gap-2">
                <div className={`w-6 h-6 rounded-md flex items-center justify-center shrink-0 ${d.iconBg}`}>
                  <d.icon className={`w-3.5 h-3.5 ${d.iconColor}`} />
                </div>
                <span className="text-[10px] font-bold text-foreground font-mono tracking-wide leading-tight">{d.label}</span>
              </div>
              <div className="space-y-0.5">
                {d.tools.map(t => (
                  <div key={t} className="text-[9px] text-muted-foreground/50 leading-snug truncate">{t}</div>
                ))}
              </div>
              <div className={`text-[9px] font-mono transition-colors mt-auto ${d.iconColor} opacity-50 group-hover:opacity-100`}>
                Open tools →
              </div>
            </a>
          ))}
        </div>
      </CollapsibleSection>

      {/* ── Cyber Governance & AI Compliance ─────────────────────────────────── */}
      <CollapsibleSection
        storageKey="dashboard.section.cyber"
        titleNode={<h2 className="text-sm font-bold text-foreground font-mono uppercase tracking-widest">Cyber Governance &amp; AI Compliance</h2>}
        subtitleNode={<p className="text-xs text-muted-foreground mt-0.5 font-mono">NIST CSF 2.0 · IEC 62443 · NIST AI RMF · 10 CFR 73.54 · ISO 42001 · EO 14110 — regulation-grounded assessors</p>}
        rightSlot={(
          <a
            href={`${KOJIE_BASE}/#cybersecurity`}
            className="text-xs text-emerald-400 hover:underline font-mono flex items-center gap-1"
            onClick={(e) => e.stopPropagation()}
          >
            All Cyber tools <ExternalLink className="w-3 h-3" />
          </a>
        )}
      >
        <div className="grid grid-cols-2 sm:grid-cols-3 xl:grid-cols-6 gap-2">
          {CYBER_GOV_TOOLS.map(t => (
            <a
              key={t.key}
              href={`${KOJIE_BASE}/${t.key}`}
              className={`group p-3 rounded-xl border border-border/50 hover:border-current/30 bg-card transition-all duration-200 flex flex-col gap-2 ${t.color}`}
            >
              <div className={`self-start px-1.5 py-0.5 rounded text-[9px] font-bold font-mono ${t.bg} ${t.color}`}>{t.label}</div>
              <div className="space-y-0.5">
                {t.regs.map(r => (
                  <div key={r} className="text-[9px] text-muted-foreground/50 leading-snug">{r}</div>
                ))}
              </div>
              <div className={`text-[9px] font-mono transition-colors mt-auto ${t.color} opacity-50 group-hover:opacity-100`}>
                Assess →
              </div>
            </a>
          ))}
        </div>
      </CollapsibleSection>

      {/* ── AutoSpec Cross-Platform Section ──────────────────────────────────── */}
      <CollapsibleSection
        storageKey="dashboard.section.autospec"
        titleNode={<h2 className="text-sm font-bold text-foreground font-mono uppercase tracking-widest">AutoSpec — Automation Engineering</h2>}
        subtitleNode={<p className="text-xs text-muted-foreground mt-0.5 font-mono">Process safety, functional safety, drives, robotics &amp; controls — 28+ calculators</p>}
        rightSlot={(
          <a
            href={AUTOSPEC_BASE}
            target="_blank"
            rel="noopener noreferrer"
            className="text-xs text-amber-400 hover:underline font-mono flex items-center gap-1"
            onClick={(e) => e.stopPropagation()}
          >
            Open AutoSpec <ExternalLink className="w-3 h-3" />
          </a>
        )}
      >
        <div className="grid grid-cols-2 sm:grid-cols-4 xl:grid-cols-8 gap-2">
          {AUTOSPEC_TOOLS.map(t => (
            <a
              key={t.key}
              href={`${AUTOSPEC_BASE}/${t.key}`}
              target="_blank"
              rel="noopener noreferrer"
              className="group p-3 rounded-xl border border-border/50 hover:border-amber-400/30 bg-card hover:bg-amber-400/5 transition-all duration-200 flex flex-col gap-2"
            >
              <span className={`text-[10px] font-bold font-mono tracking-wide leading-tight ${t.iconColor}`}>{t.label}</span>
              <div className="space-y-0.5">
                {t.tools.map(tool => (
                  <div key={tool} className="text-[9px] text-muted-foreground/50 leading-snug truncate">{tool}</div>
                ))}
              </div>
              <div className={`text-[9px] font-mono transition-colors mt-auto ${t.iconColor} opacity-50 group-hover:opacity-100`}>
                Open →
              </div>
            </a>
          ))}
        </div>
      </CollapsibleSection>

      <Dialog open={!!deleteTarget} onOpenChange={(v) => { if (!v) setDeleteTarget(null); }}>
        <DialogContent className="bg-card border-border max-w-sm">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2 font-display text-xl text-destructive">
              <AlertTriangle className="w-5 h-5" />
              Delete Project
            </DialogTitle>
          </DialogHeader>
          <div className="py-3">
            <p className="text-sm text-muted-foreground">
              Are you sure you want to permanently delete{" "}
              <span className="font-bold text-foreground">"{deleteTarget?.name}"</span>? This will remove all
              project data, photos, measurements, and survey records. This action cannot be undone.
            </p>
          </div>
          <DialogFooter className="gap-2">
            <Button
              variant="outline"
              onClick={() => setDeleteTarget(null)}
              className="border-border text-xs"
            >
              Cancel
            </Button>
            <Button
              onClick={() => deleteTarget && deleteMutation.mutate(deleteTarget.id)}
              disabled={deleteMutation.isPending}
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90 text-xs"
            >
              {deleteMutation.isPending ? "Deleting…" : "Yes, Delete Project"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <NewProjectModal
        open={showNewProject}
        onClose={() => setShowNewProject(false)}
        onCreated={handleProjectCreated}
      />
    </div>
    </>
  );
}

function EmptyState({
  onNewProject,
  onExploreDemo,
  isDemoLoading,
  userEmail,
}: {
  onNewProject: () => void;
  onExploreDemo: () => void;
  isDemoLoading: boolean;
  userEmail: string;
}) {
  return (
    <div className="flex flex-col items-center justify-center py-16 text-center gap-8 max-w-2xl mx-auto">
      <div className="relative">
        <div className="w-24 h-24 rounded-3xl bg-primary/10 border border-primary/20 flex items-center justify-center">
          <FolderOpen className="w-12 h-12 text-primary" />
        </div>
        <div className="absolute -top-2 -right-2 w-8 h-8 rounded-xl bg-secondary/20 border border-secondary/30 flex items-center justify-center">
          <Zap className="w-4 h-4 text-secondary" />
        </div>
      </div>

      <div className="space-y-3">
        <h2 className="text-3xl font-display font-black text-foreground">
          Your workspace is ready.
        </h2>
        <p className="text-muted-foreground text-base leading-relaxed max-w-lg">
          Welcome to Guardian Posse™. Create your first project and the intelligence layer wires everything
          together automatically — or explore a fully-loaded demo project to see it in action.
        </p>
        {userEmail && (
          <p className="text-xs font-mono text-muted-foreground/60">
            Signed in as {userEmail}
          </p>
        )}
      </div>

      <div className="flex flex-col sm:flex-row items-center gap-3 w-full max-w-md">
        <Button
          className="flex-1 bg-primary text-primary-foreground hover:bg-primary/90 font-bold tracking-wide shadow-lg shadow-primary/20 px-6 py-6 text-base"
          onClick={onNewProject}
        >
          <Plus className="w-5 h-5 mr-2" />
          Create Your First Project
        </Button>

        <Button
          variant="outline"
          className="flex-1 border-primary/30 text-primary hover:bg-primary/10 hover:border-primary/60 font-semibold px-6 py-6 text-base"
          onClick={onExploreDemo}
          disabled={isDemoLoading}
        >
          {isDemoLoading ? (
            <>
              <span className="w-4 h-4 mr-2 border-2 border-primary/50 border-t-primary rounded-full animate-spin" />
              Loading Demo…
            </>
          ) : (
            <>
              <Brain className="w-5 h-5 mr-2" />
              Explore Demo Project
            </>
          )}
        </Button>
      </div>

      <p className="text-xs text-muted-foreground/50 -mt-4">
        The demo loads a real nuclear D&D project — Elk Creek Generating Station — with live AI insights across all 9 modules.
      </p>

      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 w-full pt-2">
        <OnboardingCard
          icon={Upload}
          title="Upload Photos"
          description="Drag-and-drop site photos — the AI reads them immediately for quantity surveying."
        />
        <OnboardingCard
          icon={Wifi}
          title="Connect Integrations"
          description="Link Multivista, Procore, or direct LSC lab data feeds for live survey data."
        />
        <OnboardingCard
          icon={Atom}
          title="MARSSIM Surveys"
          description="Configure DCGL values, survey units, and isotope sets for NRC-ready FSS reports."
        />
      </div>

      <div className="flex items-center gap-2 px-4 py-3 rounded-xl bg-card border border-border/50 text-xs text-muted-foreground">
        <Shield className="w-4 h-4 text-primary shrink-0" />
        <span>
          Your projects are private to your account — no other user can see your data.
          All API calls are logged and audited in real time by Guardian Posse Security.
        </span>
      </div>
    </div>
  );
}

/**
 * Collapsible accordion section used to fold the colored tool catalogs
 * (Disciplines, Cyber Gov, AutoSpec) below the white-text Active Projects
 * region. Defaults to collapsed; the per-section open/closed state is
 * persisted in localStorage under `storageKey` so the operator's preference
 * survives page reloads. The header is a real <button> for keyboard/AT
 * accessibility, with `aria-expanded` and `aria-controls` wired to the
 * panel id. Anchor children inside `rightSlot` stop propagation so clicking
 * "All tools →" does NOT also toggle the section.
 */
function CollapsibleSection({
  storageKey,
  titleNode,
  subtitleNode,
  rightSlot,
  children,
}: {
  storageKey: string;
  titleNode: React.ReactNode;
  subtitleNode?: React.ReactNode;
  rightSlot?: React.ReactNode;
  children: React.ReactNode;
}) {
  const [open, setOpen] = useState<boolean>(() => {
    try {
      return localStorage.getItem(storageKey) === "1";
    } catch {
      return false;
    }
  });
  const toggle = () => {
    setOpen((prev) => {
      const next = !prev;
      try { localStorage.setItem(storageKey, next ? "1" : "0"); } catch { /* private mode */ }
      return next;
    });
  };
  const panelId = `${storageKey}-panel`;
  return (
    <div className="pt-6 border-t border-border/40">
      <button
        type="button"
        onClick={toggle}
        aria-expanded={open}
        aria-controls={panelId}
        className="w-full flex items-center justify-between gap-4 mb-3 text-left group focus:outline-none focus-visible:ring-2 focus-visible:ring-primary/40 rounded-md"
      >
        <div className="flex items-center gap-3 min-w-0 flex-1">
          <ChevronDown
            className={`w-4 h-4 text-muted-foreground shrink-0 transition-transform duration-200 ${open ? "rotate-0" : "-rotate-90"}`}
          />
          <div className="min-w-0">
            {titleNode}
            {subtitleNode}
          </div>
        </div>
        {rightSlot && <div className="shrink-0">{rightSlot}</div>}
      </button>
      {open && <div id={panelId}>{children}</div>}
    </div>
  );
}

function OnboardingCard({
  icon: Icon,
  title,
  description,
}: {
  icon: React.ElementType;
  title: string;
  description: string;
}) {
  return (
    <div className="flex flex-col gap-3 p-5 bg-card border border-border/50 rounded-2xl text-left">
      <div className="w-10 h-10 rounded-xl bg-muted flex items-center justify-center">
        <Icon className="w-5 h-5 text-primary" />
      </div>
      <div>
        <p className="text-sm font-bold text-foreground mb-1">{title}</p>
        <p className="text-xs text-muted-foreground leading-relaxed">{description}</p>
      </div>
    </div>
  );
}
