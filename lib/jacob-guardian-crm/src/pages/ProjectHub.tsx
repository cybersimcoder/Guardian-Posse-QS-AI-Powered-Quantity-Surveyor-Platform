// ProjectHub.tsx — Sovereign Project Vault
// GP-#1749 DARN-CR · Distributed Architecture Resilience Network entry point
// Lists projects + New Project modal → routes to ProjectDetail command center

import { useState, useEffect } from "react";
import { Link, useLocation } from "wouter";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from "@/components/ui/dialog";
import {
  FolderOpen, Plus, Loader2, Shield, GitBranch, Zap, Globe,
  Clock, ChevronRight, Radio, Lock, Brain, BarChart3, Cpu, AlertTriangle,
  CheckCircle2, Circle, Layers, X
} from "lucide-react";

function getApiBase() {
  const base = import.meta.env.BASE_URL ?? "/";
  const parts = base.replace(/\/$/, "").split("/");
  parts.pop();
  return parts.join("/") || "";
}

// ── Types ─────────────────────────────────────────────────────────────────────

interface Project {
  id: number;
  name: string;
  address: string | null;
  clientName: string | null;
  status: string;
  overallCompletion: number;
  createdAt: string;
  lastUpdateDate: string;
}

// ── Config ────────────────────────────────────────────────────────────────────

const PROJECT_TYPES = [
  { value: "cmmc",        label: "CMMC Assessment",         icon: Shield,    color: "text-primary" },
  { value: "ot-security", label: "OT Security",             icon: Cpu,       color: "text-amber-400" },
  { value: "nuclear",     label: "Nuclear D&D",             icon: AlertTriangle, color: "text-red-400" },
  { value: "distributed", label: "Distributed Infra",       icon: Globe,     color: "text-cyan-400" },
  { value: "pentest",     label: "Pentest Engagement",      icon: Zap,       color: "text-violet-400" },
  { value: "patch-mgmt",  label: "White-Label Patch Mgmt",  icon: Layers,    color: "text-emerald-400" },
  { value: "custom",      label: "Custom",                  icon: FolderOpen, color: "text-muted-foreground" },
];

const FRAMEWORKS = [
  "CMMC L1", "CMMC L2", "NIST 800-171", "NIST 800-53",
  "NIST SP 800-160 Vol. 1 Rev. 1", "NIST SP 800-160 Vol. 2 Rev. 1",
  "SOC 2 Type II", "NERC CIP", "IEC 62443", "FedRAMP", "DOE M 470.4", "Custom",
];

const ARCH_TYPES = [
  { value: "centralized",  label: "Centralized" },
  { value: "distributed",  label: "Distributed Mesh" },
  { value: "hybrid",       label: "Hybrid (VPN + Mesh)" },
  { value: "pqc-overlay",  label: "PQC Overlay (ML-KEM-768)" },
  { value: "air-gapped",   label: "Air-Gapped + Relay" },
];

// ── Project Card ──────────────────────────────────────────────────────────────

function ProjectCard({ p }: { p: Project }) {
  const pct = Math.min(100, p.overallCompletion);
  const statusColor = p.status === "active" ? "text-emerald-400" : p.status === "completed" ? "text-primary" : "text-amber-400";
  return (
    <Link href={`/projects/${p.id}`}>
      <div className="group border border-border/40 bg-card/20 hover:border-primary/40 hover:bg-card/40 transition-all cursor-pointer p-5 space-y-3">
        <div className="flex items-start justify-between gap-2">
          <div className="space-y-0.5 min-w-0">
            <div className="font-semibold text-sm leading-tight truncate">{p.name}</div>
            {p.clientName && <div className="text-xs text-muted-foreground truncate">{p.clientName}</div>}
            {p.address && <div className="text-[10px] font-mono text-muted-foreground/50 truncate">{p.address}</div>}
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <span className={`text-[10px] font-mono uppercase ${statusColor}`}>{p.status}</span>
            <ChevronRight className="w-3.5 h-3.5 text-muted-foreground/40 group-hover:text-primary transition-colors" />
          </div>
        </div>
        <div className="space-y-1">
          <div className="flex justify-between text-[10px] font-mono text-muted-foreground/60">
            <span>Completion</span><span>{pct}%</span>
          </div>
          <div className="h-1 bg-border/30 overflow-hidden">
            <div className="h-full bg-primary/60 transition-all" style={{ width: `${pct}%` }} />
          </div>
        </div>
        <div className="flex items-center gap-2 text-[10px] font-mono text-muted-foreground/40">
          <Clock className="w-3 h-3" />
          {new Date(p.createdAt).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" })}
        </div>
      </div>
    </Link>
  );
}

// ── New Project Modal ─────────────────────────────────────────────────────────

function NewProjectModal({ open, onOpenChange, onCreate }: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onCreate: (p: Project, meta: ProjectMeta) => void;
}) {
  const [step, setStep] = useState<1 | 2>(1);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [form, setForm] = useState({
    name: "", clientName: "", address: "",
    projectType: "cmmc", framework: "CMMC L2",
    architecture: "distributed",
  });

  function set(k: string, v: string) { setForm(f => ({ ...f, [k]: v })); }

  async function handleCreate() {
    if (!form.name.trim()) { setError("Project name is required"); return; }
    setSaving(true); setError(null);
    try {
      const res = await fetch(`${getApiBase()}/api/projects`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name: form.name, clientName: form.clientName, address: form.address, status: "active" }),
      });
      if (!res.ok) throw new Error(await res.text());
      const p = await res.json() as Project;
      // Persist metadata for this project in sessionStorage
      const meta: ProjectMeta = { projectType: form.projectType, framework: form.framework, architecture: form.architecture };
      sessionStorage.setItem(`proj_meta_${p.id}`, JSON.stringify(meta));
      onCreate(p, meta);
      onOpenChange(false);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : "Create failed");
      setSaving(false);
    }
  }

  const typeConfig = PROJECT_TYPES.find(t => t.value === form.projectType) ?? PROJECT_TYPES[0];
  const TypeIcon = typeConfig.icon;

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-lg p-0 gap-0 border-border rounded-none max-h-[100dvh] flex flex-col bg-card">
        {/* Header */}
        <DialogHeader className="flex flex-row items-center justify-between border-b border-border/50 p-5 flex-shrink-0 text-left">
          <div className="space-y-0.5">
            <DialogDescription className="text-[10px] font-mono uppercase tracking-widest text-primary">
              DARN-CR · GP-#1749 · New Sovereign Project
            </DialogDescription>
            <DialogTitle className="font-bold">Start a Project</DialogTitle>
          </div>
        </DialogHeader>

        {/* Step indicator */}
        <div className="flex border-b border-border/30 flex-shrink-0">
          {[1, 2].map(s => (
            <button key={s} type="button" onClick={() => s < 2 || step > 1 ? setStep(s as 1 | 2) : null}
              className={`flex-1 py-2.5 text-[10px] font-mono uppercase tracking-wider transition-colors ${step === s ? "bg-primary/10 text-primary border-b-2 border-primary" : "text-muted-foreground hover:text-foreground"}`}>
              {s === 1 ? "1 · Identity" : "2 · Architecture"}
            </button>
          ))}
        </div>

        <div className="p-5 space-y-4 overflow-y-auto">
          {step === 1 && (
            <>
              <div className="space-y-2">
                <label htmlFor="f-name" className="text-[10px] font-mono uppercase tracking-wider text-muted-foreground">Project Name *</label>
                <input id="f-name" value={form.name} onChange={e => set("name", e.target.value)}
                  placeholder="e.g. Apex Defense CMMC L2 Assessment"
                  className="w-full border border-border/50 bg-background px-3 py-2 text-sm focus:border-primary/50 focus:outline-none" />
              </div>
              <div className="space-y-2">
                <label htmlFor="f-client" className="text-[10px] font-mono uppercase tracking-wider text-muted-foreground">Client Name</label>
                <input id="f-client" value={form.clientName} onChange={e => set("clientName", e.target.value)}
                  placeholder="e.g. Apex Defense Systems LLC"
                  className="w-full border border-border/50 bg-background px-3 py-2 text-sm focus:border-primary/50 focus:outline-none" />
              </div>
              <div className="space-y-2">
                <label htmlFor="f-addr" className="text-[10px] font-mono uppercase tracking-wider text-muted-foreground">Address / Site</label>
                <input id="f-addr" value={form.address} onChange={e => set("address", e.target.value)}
                  placeholder="e.g. 1234 Defense Ave, Arlington, VA"
                  className="w-full border border-border/50 bg-background px-3 py-2 text-sm focus:border-primary/50 focus:outline-none" />
              </div>
              <div className="space-y-2" role="group" aria-labelledby="f-ptype">
                <label id="f-ptype" className="text-[10px] font-mono uppercase tracking-wider text-muted-foreground">Project Type</label>
                <div className="grid grid-cols-2 gap-2">
                  {PROJECT_TYPES.map(t => {
                    const Icon = t.icon;
                    return (
                      <button type="button" key={t.value} onClick={() => set("projectType", t.value)}
                        className={`flex items-center gap-2 border px-3 py-2 text-xs transition-all ${form.projectType === t.value ? "border-primary bg-primary/10 text-primary" : "border-border/40 hover:border-border text-muted-foreground"}`}>
                        <Icon className={`w-3.5 h-3.5 ${form.projectType === t.value ? "text-primary" : t.color}`} />
                        {t.label}
                      </button>
                    );
                  })}
                </div>
              </div>
              <button type="button" onClick={() => setStep(2)} className="w-full py-2.5 min-h-[44px] sm:min-h-[auto] bg-card border border-primary/40 text-primary text-sm font-mono hover:bg-primary/10 transition-colors mt-2">
                Next: Architecture →
              </button>
            </>
          )}

          {step === 2 && (
            <>
              <div className="space-y-2" role="group" aria-labelledby="f-fw">
                <label id="f-fw" className="text-[10px] font-mono uppercase tracking-wider text-muted-foreground">Compliance Framework</label>
                <div className="grid grid-cols-2 gap-2">
                  {FRAMEWORKS.map(f => (
                    <button key={f} type="button" onClick={() => set("framework", f)}
                      className={`border px-3 py-1.5 text-xs transition-all ${form.framework === f ? "border-primary bg-primary/10 text-primary" : "border-border/40 hover:border-border text-muted-foreground"}`}>
                      {f}
                    </button>
                  ))}
                </div>
              </div>
              <div className="space-y-2" role="group" aria-labelledby="f-arch">
                <label id="f-arch" className="text-[10px] font-mono uppercase tracking-wider text-muted-foreground">Network Architecture</label>
                <div className="space-y-2">
                  {ARCH_TYPES.map(a => (
                    <button key={a.value} type="button" onClick={() => set("architecture", a.value)}
                      className={`w-full flex items-center gap-3 border px-3 py-2 text-xs transition-all ${form.architecture === a.value ? "border-primary bg-primary/10 text-primary" : "border-border/40 hover:border-border text-muted-foreground"}`}>
                      <div className={`w-3 h-3 border rounded-full ${form.architecture === a.value ? "border-primary bg-primary" : "border-muted-foreground/40"}`} />
                      {a.label}
                    </button>
                  ))}
                </div>
              </div>

              {/* Preview */}
              <div className="border border-border/30 bg-background/30 p-3 space-y-1 text-[10px] font-mono">
                <div className="text-muted-foreground/60 uppercase mb-2">Project Summary</div>
                <div><span className="text-muted-foreground/60">Name: </span>{form.name || "—"}</div>
                <div><span className="text-muted-foreground/60">Client: </span>{form.clientName || "—"}</div>
                <div className="flex items-center gap-1.5">
                  <TypeIcon className={`w-3 h-3 ${typeConfig.color}`} />
                  <span className="text-muted-foreground/60">Type: </span>{typeConfig.label}
                </div>
                <div><span className="text-muted-foreground/60">Framework: </span>{form.framework}</div>
                <div><span className="text-muted-foreground/60">Architecture: </span>{ARCH_TYPES.find(a => a.value === form.architecture)?.label}</div>
              </div>

              {error && <div className="text-xs text-red-400 border border-red-400/20 bg-red-400/5 px-3 py-2">{error}</div>}

              <div className="flex flex-col sm:flex-row gap-3 mt-2">
                <button type="button" onClick={() => setStep(1)} className="w-full sm:w-1/2 py-2.5 min-h-[44px] sm:min-h-[auto] border border-border/50 text-sm font-mono text-muted-foreground hover:text-foreground transition-colors">← Back</button>
                <button type="button" onClick={handleCreate} disabled={saving || !form.name.trim()}
                  className="w-full sm:w-1/2 py-2.5 min-h-[44px] sm:min-h-[auto] bg-primary text-background text-sm font-bold font-mono hover:opacity-90 transition-opacity disabled:opacity-40 flex items-center justify-center gap-2">
                  {saving ? <Loader2 className="w-4 h-4 animate-spin" /> : <Plus className="w-4 h-4" />}
                  {saving ? "Creating…" : "Launch Project"}
                </button>
              </div>
            </>
          )}
        </div>
      </DialogContent>
    </Dialog>
  );
}

export interface ProjectMeta {
  projectType: string;
  framework: string;
  architecture: string;
}

// ── Main Export ───────────────────────────────────────────────────────────────

export default function ProjectHub() {
  const [, navigate] = useLocation();
  const [projects, setProjects] = useState<Project[]>([]);
  const [loading, setLoading] = useState(true);
  const [showModal, setShowModal] = useState(false);

  useEffect(() => {
    fetch(`${getApiBase()}/api/projects`)
      .then(r => r.json())
      .then((data: unknown) => {
        setProjects(Array.isArray(data) ? data as Project[] : []);
        setLoading(false);
      })
      .catch(() => setLoading(false));
  }, []);

  function handleCreated(p: Project) {
    setShowModal(false);
    navigate(`/projects/${p.id}`);
  }

  const active   = projects.filter(p => p.status === "active").length;
  const complete = projects.filter(p => p.status === "completed").length;

  return (
    <div className="max-w-5xl mx-auto space-y-8">
      {/* Header */}
      <div className="space-y-2">
        <div className="flex items-center gap-3 flex-wrap">
          <div className="text-[10px] font-mono uppercase tracking-widest text-primary border border-primary/30 bg-primary/5 px-2.5 py-1">
            DARN-CR · GP-#1749
          </div>
          <div className="text-[10px] font-mono border border-border/40 px-2.5 py-1 text-muted-foreground">
            Sovereign Project Vault
          </div>
          <button onClick={() => setShowModal(true)}
            className="ml-auto flex items-center gap-2 bg-primary text-background text-xs font-bold font-mono px-4 py-2 hover:opacity-90 transition-opacity">
            <Plus className="w-3.5 h-3.5" /> New Project
          </button>
        </div>
        <h1 className="text-2xl font-bold tracking-tight flex items-center gap-3">
          <FolderOpen className="w-6 h-6 text-primary" />
          Projects
        </h1>
        <p className="text-sm text-muted-foreground max-w-2xl leading-relaxed">
          Each project is a sovereign operations container — distributed architecture, pentest engagement,
          white-label patch delivery, governance chain, and doc intelligence all scoped per client.
        </p>
      </div>

      {/* Stats */}
      {!loading && (
        <div className="grid grid-cols-3 gap-4">
          {[
            { label: "Total Projects", value: projects.length, icon: FolderOpen, color: "text-foreground" },
            { label: "Active",         value: active,          icon: Radio,       color: "text-emerald-400" },
            { label: "Completed",      value: complete,        icon: CheckCircle2, color: "text-primary" },
          ].map(s => {
            const Icon = s.icon;
            return (
              <div key={s.label} className="border border-border/40 bg-card/20 p-4 space-y-1">
                <div className="flex items-center gap-2">
                  <Icon className={`w-4 h-4 ${s.color}`} />
                  <span className="text-[10px] font-mono uppercase text-muted-foreground/60">{s.label}</span>
                </div>
                <div className={`text-2xl font-bold ${s.color}`}>{s.value}</div>
              </div>
            );
          })}
        </div>
      )}

      {/* Project list */}
      {loading ? (
        <div className="flex items-center gap-2 text-muted-foreground text-sm">
          <Loader2 className="w-4 h-4 animate-spin" /> Loading projects…
        </div>
      ) : projects.length === 0 ? (
        <div className="border border-dashed border-border/40 p-12 text-center space-y-4">
          <Circle className="w-8 h-8 text-muted-foreground/30 mx-auto" />
          <div className="space-y-1">
            <div className="text-sm font-medium text-muted-foreground">No projects yet</div>
            <div className="text-xs text-muted-foreground/50">Create your first sovereign project to begin distributed operations.</div>
          </div>
          <button onClick={() => setShowModal(true)}
            className="flex items-center gap-2 mx-auto bg-primary text-background text-xs font-bold font-mono px-4 py-2 hover:opacity-90">
            <Plus className="w-3.5 h-3.5" /> Start First Project
          </button>
        </div>
      ) : (
        <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {projects.map(p => <ProjectCard key={p.id} p={p} />)}
          {/* Add project card */}
          <button onClick={() => setShowModal(true)}
            className="border border-dashed border-border/30 hover:border-primary/30 hover:bg-card/10 transition-all p-5 flex flex-col items-center justify-center gap-2 text-muted-foreground/40 hover:text-primary cursor-pointer min-h-[140px]">
            <Plus className="w-6 h-6" />
            <span className="text-xs font-mono">New Project</span>
          </button>
        </div>
      )}

      {/* Invention receipts */}
      <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-3 border-t border-border/30 pt-6">
        {[
          { code: "DARN-CR", gp: "GP-#1749", title: "Distributed Architecture Resilience Network" },
          { code: "WLPM-CR", gp: "GP-#1750", title: "White-Label Patch Manager" },
          { code: "PCDI-CR", gp: "GP-#1751", title: "Pentest→Compliance Doc Intelligence Feed" },
          { code: "ZCOA-CR", gp: "GP-#1752", title: "Zapier Compliance Orchestration Automator" },
          { code: "PQMT-CR", gp: "GP-#1753", title: "PQC Mesh Tunnel Overlay (ML-KEM-768)" },
        ].map(r => (
          <div key={r.code} className="border border-primary/20 bg-primary/5 px-3 py-2 space-y-0.5">
            <div className="text-[10px] font-mono text-primary">{r.code} · {r.gp}</div>
            <div className="text-xs text-muted-foreground">{r.title}</div>
          </div>
        ))}
      </div>

      <NewProjectModal open={showModal} onOpenChange={setShowModal} onCreate={handleCreated} />
    </div>
  );
}
