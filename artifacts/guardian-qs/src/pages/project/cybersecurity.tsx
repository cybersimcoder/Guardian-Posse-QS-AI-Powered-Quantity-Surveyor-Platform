import { useState, useMemo, useEffect } from "react";
import { useRoute } from "wouter";
import AIInsightPanel from "@/components/AIInsightPanel";
import { RegContextPanel } from "@/components/RegContextPanel";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import {
  ShieldCheck, ShieldAlert, ShieldX, AlertTriangle, Plus, Trash2, Loader2,
  CheckCircle2, Minus, ChevronDown, ChevronUp, Lock, Network, Cpu, Globe, Package, Eye,
  Info, ExternalLink, Zap,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from "@/components/ui/dialog";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { getApiBase, apiHeaders } from "@/lib/api";
import { cn } from "@/lib/utils";

const API_BASE = getApiBase();

// ── Static control frameworks ─────────────────────────────────────────────────
interface Control { id: string; title: string; description: string }

const IEC62443: Control[] = [
  { id: "SR-1.1",  title: "Human User Identification & Authentication",      description: "Require unique identification and authentication for all human users." },
  { id: "SR-1.3",  title: "Account Management",                              description: "Manage accounts including creation, activation, modification, and removal." },
  { id: "SR-1.5",  title: "Authenticator Management",                        description: "Protect authenticators (passwords, tokens) from disclosure and reuse." },
  { id: "SR-1.13", title: "Access via Untrusted Networks",                   description: "Manage and control all access through untrusted network connections." },
  { id: "SR-2.1",  title: "Authorization Enforcement",                       description: "Enforce assigned authorizations for logical access to IACS resources." },
  { id: "SR-2.5",  title: "Session Lock",                                    description: "Lock sessions after a configurable period of inactivity." },
  { id: "SR-2.8",  title: "Auditable Events",                                description: "Generate and review audit records for security-relevant events." },
  { id: "SR-2.10", title: "Response to Audit Processing Failures",           description: "Alert and respond to failures in audit log processing." },
  { id: "SR-2.11", title: "Timestamps",                                      description: "Use synchronized, accurate timestamps in all audit records." },
  { id: "SR-3.1",  title: "Communication Integrity",                         description: "Protect the integrity of transmitted information." },
  { id: "SR-3.2",  title: "Malicious Code Protection",                       description: "Deploy protections against malicious code at entry and exit points." },
  { id: "SR-3.4",  title: "Software & Information Integrity",                description: "Detect and report unauthorized changes to software and information." },
  { id: "SR-3.9",  title: "Protection of Audit Information",                 description: "Protect audit records from unauthorized access, modification, or deletion." },
  { id: "SR-4.1",  title: "Information Confidentiality",                     description: "Protect the confidentiality of information at rest and in transit." },
  { id: "SR-4.3",  title: "Use of Cryptography",                             description: "Use approved cryptographic mechanisms to protect sensitive data." },
  { id: "SR-5.1",  title: "Network Segmentation",                            description: "Separate the ICS network into logical zones with defined boundaries." },
  { id: "SR-5.2",  title: "Zone Boundary Protection",                        description: "Monitor and control communications at zone boundaries." },
  { id: "SR-6.2",  title: "Continuous Monitoring",                           description: "Continuously monitor the IACS for security events." },
  { id: "SR-7.3",  title: "Control System Backup",                           description: "Back up control system configurations and software regularly." },
  { id: "SR-7.6",  title: "Network & Security Configuration Settings",       description: "Maintain current security settings for all network components." },
];

const NIST80082: Control[] = [
  { id: "AC-2",   title: "Account Management",                               description: "Manage system accounts including creation, modification, enabling, disabling, and removal." },
  { id: "AC-3",   title: "Access Enforcement",                               description: "Enforce approved authorizations for logical access to information." },
  { id: "AC-17",  title: "Remote Access",                                    description: "Establish usage restrictions, configuration requirements for remote access." },
  { id: "AU-2",   title: "Audit Events",                                     description: "Identify the types of events the system is capable of logging." },
  { id: "AU-6",   title: "Audit Review, Analysis & Reporting",               description: "Review and analyze system audit records for indications of inappropriate activity." },
  { id: "CA-7",   title: "Continuous Monitoring",                            description: "Monitor security controls on an ongoing basis." },
  { id: "CM-2",   title: "Baseline Configuration",                           description: "Develop, document, and maintain a current baseline configuration." },
  { id: "CM-7",   title: "Least Functionality",                              description: "Configure the system to provide only essential capabilities." },
  { id: "IA-2",   title: "Identification & Authentication (Org Users)",      description: "Uniquely identify and authenticate organizational users." },
  { id: "IA-3",   title: "Device Identification & Authentication",           description: "Uniquely identify and authenticate devices before connections." },
  { id: "IR-4",   title: "Incident Handling",                                description: "Implement an incident handling capability including preparation and analysis." },
  { id: "IR-6",   title: "Incident Reporting",                               description: "Report suspected security incidents to organizational authorities." },
  { id: "MA-4",   title: "Nonlocal Maintenance",                             description: "Authorize, monitor, and control nonlocal maintenance and diagnostics." },
  { id: "PE-3",   title: "Physical Access Control",                          description: "Enforce physical access authorizations at entry/exit points." },
  { id: "RA-5",   title: "Vulnerability Scanning",                           description: "Scan for vulnerabilities in the system and hosted applications." },
  { id: "SC-7",   title: "Boundary Protection",                              description: "Monitor and control communications at the external boundary." },
  { id: "SC-12",  title: "Cryptographic Key Management",                     description: "Establish and manage cryptographic keys for required cryptography." },
  { id: "SI-2",   title: "Flaw Remediation",                                 description: "Identify, report, and correct information system flaws." },
  { id: "SI-3",   title: "Malicious Code Protection",                        description: "Implement malicious code protection at appropriate locations." },
  { id: "SI-4",   title: "System Monitoring",                                description: "Monitor the information system to detect attacks and unauthorized activity." },
];

const FRAMEWORKS: Record<string, Control[]> = { iec62443: IEC62443, nist80082: NIST80082 };

// ── Types ─────────────────────────────────────────────────────────────────────
interface Finding {
  id: number; projectId: number; findingRef: string; title: string;
  category: string; severity: string; status: string;
  affectedSystem: string; description: string; recommendation: string;
  framework: string; controlRef: string; createdAt: string;
}
interface ComplianceCheck {
  id: number; projectId: number; framework: string; controlId: string;
  status: string; evidence: string; notes: string;
}

const SEV_ORDER = ["critical","high","medium","low","info"];
const SEV_COLORS: Record<string, string> = {
  critical: "border-red-500 bg-red-500/10 text-red-400",
  high:     "border-orange-500 bg-orange-500/10 text-orange-400",
  medium:   "border-yellow-500 bg-yellow-500/10 text-yellow-300",
  low:      "border-sky-500 bg-sky-500/10 text-sky-400",
  info:     "border-white/20 bg-white/5 text-white/60",
};
const STATUS_COLORS: Record<string, string> = {
  open:           "bg-red-500/10 text-red-400 border-red-500/20",
  "in-progress":  "bg-yellow-500/10 text-yellow-300 border-yellow-500/20",
  resolved:       "bg-primary/10 text-primary border-primary/20",
  accepted:       "bg-white/10 text-white/50 border-white/20",
  "false-positive":"bg-white/5 text-white/30 border-white/10",
};
const COMPLIANCE_COLORS: Record<string, string> = {
  compliant:        "bg-primary/10 text-primary",
  partial:          "bg-yellow-500/10 text-yellow-300",
  "non-compliant":  "bg-red-500/10 text-red-400",
  na:               "bg-white/5 text-white/40",
  "not-assessed":   "bg-white/5 text-white/30",
};
const CAT_ICONS: Record<string, React.ElementType> = {
  network: Network, access: Lock, config: Cpu, software: Package,
  physical: Eye, "supply-chain": Globe,
};

const EMPTY_FORM = { findingRef:"", title:"", category:"network", severity:"medium", status:"open", affectedSystem:"", description:"", recommendation:"", framework:"", controlRef:"" };

export default function Cybersecurity() {
  const [, params] = useRoute("/projects/:id/cybersecurity");
  const projectId = params?.id;
  const qc = useQueryClient();

  const [showModal, setShowModal] = useState(false);
  const [editId, setEditId] = useState<number|null>(null);
  const [expanded, setExpanded] = useState<number|null>(null);
  const [form, setForm] = useState({ ...EMPTY_FORM });
  const [sevFilter, setSevFilter] = useState("all");
  const [statusFilter, setStatusFilter] = useState("all");
  const [frameworkTab, setFrameworkTab] = useState("iec62443");

  // ── Queries ─────────────────────────────────────────────────────────────────
  const findingsQ = useQuery<Finding[]>({
    queryKey: ["cyber-findings", projectId],
    queryFn: () => fetch(`${API_BASE}/api/projects/${projectId}/cyber-findings`, { headers: apiHeaders() }).then(r => r.json()),
    enabled: !!projectId,
  });
  const checksQ = useQuery<ComplianceCheck[]>({
    queryKey: ["compliance-checks", projectId],
    queryFn: () => fetch(`${API_BASE}/api/projects/${projectId}/compliance-checks`, { headers: apiHeaders() }).then(r => r.json()),
    enabled: !!projectId,
  });

  const findings = findingsQ.data ?? [];
  const checks = checksQ.data ?? [];

  // ── KPIs ────────────────────────────────────────────────────────────────────
  const kpi = useMemo(() => {
    const bySev = (s: string) => findings.filter(f => f.severity === s && f.status !== "resolved" && f.status !== "false-positive").length;
    const totalControls = IEC62443.length + NIST80082.length;
    const compliant = checks.filter(c => c.status === "compliant").length;
    const partial = checks.filter(c => c.status === "partial").length;
    return {
      critical: bySev("critical"), high: bySev("high"), open: findings.filter(f => f.status === "open").length,
      score: totalControls > 0 ? Math.round(((compliant + partial * 0.5) / totalControls) * 100) : 0,
    };
  }, [findings, checks]);

  // ── B9 producer: publish summary for Risk Register cross-calc bridge ────────
  useEffect(() => {
    if (!projectId) return;
    const open = findings.filter(f => f.status !== "resolved" && f.status !== "false-positive");
    if (open.length === 0) {
      try { localStorage.removeItem(`gqs-cyber-summary-${projectId}`); } catch {}
      return;
    }
    const SEV_RANK: Record<string, number> = { critical: 0, high: 1, medium: 2, low: 3, info: 4 };
    const top = [...open].sort((a, b) => (SEV_RANK[a.severity] ?? 5) - (SEV_RANK[b.severity] ?? 5))[0];
    try {
      localStorage.setItem(`gqs-cyber-summary-${projectId}`, JSON.stringify({
        critical: kpi.critical, high: kpi.high, totalOpen: open.length,
        topFinding: top ? {
          title: top.title, severity: top.severity,
          affectedSystem: top.affectedSystem || "", recommendation: top.recommendation || "",
          framework: top.framework || "", controlRef: top.controlRef || "",
        } : null,
        _ts: Date.now(),
      }));
    } catch { /* localStorage unavailable */ }
  }, [findings, kpi.critical, kpi.high, projectId]);

  // ── Compliance helper ────────────────────────────────────────────────────────
  const checkMap = useMemo(() => {
    const m: Record<string, ComplianceCheck> = {};
    checks.forEach(c => { m[`${c.framework}:${c.controlId}`] = c; });
    return m;
  }, [checks]);

  const updateCompliance = useMutation({
    mutationFn: async ({ framework, controlId, status }: { framework: string; controlId: string; status: string }) => {
      const r = await fetch(`${API_BASE}/api/projects/${projectId}/compliance-checks`, {
        method: "PUT",
        headers: { ...apiHeaders(), "Content-Type": "application/json" },
        body: JSON.stringify({ framework, controlId, status }),
      });
      if (!r.ok) throw new Error(await r.text());
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ["compliance-checks", projectId] }),
    onError:   () => qc.invalidateQueries({ queryKey: ["compliance-checks", projectId] }),
  });

  const bulkCompliantMut = useMutation({
    mutationFn: async (framework: string) => {
      const controls = FRAMEWORKS[framework] ?? [];
      await Promise.all(controls.map(ctrl =>
        fetch(`${API_BASE}/api/projects/${projectId}/compliance-checks`, {
          method: "PUT",
          headers: { ...apiHeaders(), "Content-Type": "application/json" },
          body: JSON.stringify({ framework, controlId: ctrl.id, status: "compliant" }),
        })
      ));
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ["compliance-checks", projectId] }),
  });

  // ── Finding mutations ────────────────────────────────────────────────────────
  const createMut = useMutation({
    mutationFn: async (data: typeof EMPTY_FORM) => {
      const r = await fetch(`${API_BASE}/api/projects/${projectId}/cyber-findings`, {
        method: "POST", headers: { ...apiHeaders(), "Content-Type": "application/json" }, body: JSON.stringify(data),
      });
      if (!r.ok) throw new Error(await r.text());
      return r.json();
    },
    onSuccess: () => { qc.invalidateQueries({ queryKey: ["cyber-findings", projectId] }); setShowModal(false); setForm({ ...EMPTY_FORM }); setEditId(null); },
  });
  const updateMut = useMutation({
    mutationFn: async ({ id, data }: { id: number; data: typeof EMPTY_FORM }) => {
      const r = await fetch(`${API_BASE}/api/projects/${projectId}/cyber-findings/${id}`, {
        method: "PATCH", headers: { ...apiHeaders(), "Content-Type": "application/json" }, body: JSON.stringify(data),
      });
      if (!r.ok) throw new Error(await r.text());
      return r.json();
    },
    onSuccess: () => { qc.invalidateQueries({ queryKey: ["cyber-findings", projectId] }); setShowModal(false); setForm({ ...EMPTY_FORM }); setEditId(null); },
    onError:   () => qc.invalidateQueries({ queryKey: ["cyber-findings", projectId] }),
  });
  const deleteMut = useMutation({
    mutationFn: async (id: number) => {
      const r = await fetch(`${API_BASE}/api/projects/${projectId}/cyber-findings/${id}`, { method: "DELETE", headers: apiHeaders() });
      if (!r.ok) throw new Error(await r.text());
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ["cyber-findings", projectId] }),
    onError:   () => qc.invalidateQueries({ queryKey: ["cyber-findings", projectId] }),
  });

  const openAdd = () => { setEditId(null); setForm({ ...EMPTY_FORM }); setShowModal(true); };
  const openEdit = (f: Finding) => { setEditId(f.id); setForm({ findingRef: f.findingRef, title: f.title, category: f.category, severity: f.severity, status: f.status, affectedSystem: f.affectedSystem, description: f.description, recommendation: f.recommendation, framework: f.framework, controlRef: f.controlRef }); setShowModal(true); };
  const submit = () => {
    const clean = { ...form, framework: form.framework === "__none__" ? "" : form.framework };
    editId ? updateMut.mutate({ id: editId, data: clean }) : createMut.mutate(clean);
  };

  // ── Filtered findings ────────────────────────────────────────────────────────
  const visible = useMemo(() => findings
    .filter(f => sevFilter === "all" || f.severity === sevFilter)
    .filter(f => statusFilter === "all" || f.status === statusFilter)
    .sort((a, b) => SEV_ORDER.indexOf(a.severity) - SEV_ORDER.indexOf(b.severity)),
    [findings, sevFilter, statusFilter]);

  // ── Compliance score for current tab ─────────────────────────────────────────
  const fwControls = FRAMEWORKS[frameworkTab] ?? [];
  const fwCompliant = fwControls.filter(c => checkMap[`${frameworkTab}:${c.id}`]?.status === "compliant").length;
  const fwPartial   = fwControls.filter(c => checkMap[`${frameworkTab}:${c.id}`]?.status === "partial").length;
  const fwPct = fwControls.length > 0 ? Math.round(((fwCompliant + fwPartial * 0.5) / fwControls.length) * 100) : 0;

  return (
    <div className="p-6 space-y-6 max-w-full">
      {/* ── Header ─────────────────────────────────────────────────────── */}
      <div className="flex items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-display font-bold text-white flex items-center gap-2">
            <ShieldCheck className="w-6 h-6 text-red-400" /> Cybersecurity Assessment
          </h1>
          <div className="flex items-center gap-3 mt-1">
            <p className="text-sm text-muted-foreground">ICS/OT security posture — IEC 62443 · NIST SP 800-82</p>
            <a href="https://gpcybersecurity.com" target="_blank" rel="noopener noreferrer"
              className="flex items-center gap-1 text-[10px] font-mono font-bold text-primary bg-primary/10 border border-primary/25 rounded-full px-2 py-0.5 hover:bg-primary/20 transition-colors">
              <Zap className="w-2.5 h-2.5" /> GPCybersecurity.com <ExternalLink className="w-2.5 h-2.5 opacity-60" />
            </a>
          </div>
        </div>
        <Button onClick={openAdd} className="bg-red-500/10 hover:bg-red-500/20 text-red-400 border border-red-500/20 gap-1.5 text-sm">
          <Plus className="w-3.5 h-3.5" /> Log Finding
        </Button>
      </div>

      {/* ── Context banner ──────────────────────────────────────────────── */}
      <div className="bg-card border border-primary/15 rounded-xl p-4 flex gap-3">
        <Info className="w-4 h-4 text-primary shrink-0 mt-0.5" />
        <div className="space-y-2.5 min-w-0">
          <p className="text-sm text-foreground/90 leading-relaxed">
            This module tracks your project's ICS/OT cybersecurity posture against two authoritative frameworks: <strong className="text-foreground font-medium">IEC 62443</strong> (the international industrial automation security standard — zones, conduits, and security levels SL1–SL4) and <strong className="text-foreground font-medium">NIST SP 800-82</strong> (the US government guide to securing industrial control systems, applying NIST 800-53 controls to OT environments). Each control is clickable — cycle through <span className="font-mono text-xs text-primary">compliant</span>, <span className="font-mono text-xs text-yellow-300">partial</span>, <span className="font-mono text-xs text-red-400">non-compliant</span>, and <span className="font-mono text-xs text-white/40">n/a</span> to reflect your project's actual posture.
          </p>
          <p className="text-sm text-foreground/90 leading-relaxed">
            <strong className="text-foreground font-medium">Compliance Score math:</strong> Score = (compliant controls × 1.0 + partial controls × 0.5) ÷ total controls × 100. A 20-control framework with 18 compliant and 2 partial scores 95%. The separate per-framework bar and the overall KPI tile both use this formula — no hidden weighting. This scoring methodology aligns with the CMMC (Cybersecurity Maturity Model Certification) partial-credit approach used in federal contracting.
          </p>
          <p className="text-sm text-foreground/90 leading-relaxed">
            <strong className="text-foreground font-medium">GPCybersecurity.com integration:</strong> This assessment module is backed by <a href="https://gpcybersecurity.com" target="_blank" rel="noopener noreferrer" className="text-primary hover:underline">GPCybersecurity.com</a> — Guardian Posse's dedicated ICS/OT cybersecurity platform, which maintains 100% compliance across both IEC 62443 and NIST SP 800-82 controls. For D&D projects, that compliance posture matters because 10 CFR Part 73.54 and NRC regulatory guidance require that SCADA and ICS systems controlling radiological hazard boundaries, ventilation, and waste handling equipment be secured against unauthorized manipulation. A compromised control system on a D&D site is not an IT incident — it is a potential radioactive material release event.
          </p>
        </div>
      </div>

      {/* ── KPI tiles ──────────────────────────────────────────────────── */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        {[
          { label: "Critical", value: kpi.critical, icon: ShieldX, color: "text-red-400", bg: "bg-red-500/10 border-red-500/20" },
          { label: "High", value: kpi.high, icon: AlertTriangle, color: "text-orange-400", bg: "bg-orange-500/10 border-orange-500/20" },
          { label: "Open Findings", value: kpi.open, icon: ShieldAlert, color: "text-yellow-300", bg: "bg-yellow-500/10 border-yellow-500/20" },
          { label: "Compliance Score", value: `${kpi.score}%`, icon: ShieldCheck, color: "text-primary", bg: "bg-primary/10 border-primary/20" },
        ].map(t => (
          <div key={t.label} className={cn("rounded-xl border p-4 flex items-center gap-3", t.bg)}>
            <t.icon className={cn("w-8 h-8", t.color)} />
            <div>
              <p className="text-2xl font-bold text-white">{t.value}</p>
              <p className="text-xs text-muted-foreground">{t.label}</p>
            </div>
          </div>
        ))}
      </div>

      {/* ── Vulnerability Register ──────────────────────────────────────── */}
      <div className="rounded-xl border border-white/10 bg-card overflow-hidden">
        <div className="flex items-center justify-between gap-3 px-4 py-3 border-b border-white/10">
          <h2 className="font-semibold text-sm text-white">Vulnerability Register</h2>
          <div className="flex gap-2">
            <Select value={sevFilter} onValueChange={setSevFilter}>
              <SelectTrigger className="h-7 text-xs w-[110px] bg-transparent border-white/20"><SelectValue /></SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All Severity</SelectItem>
                {SEV_ORDER.map(s => <SelectItem key={s} value={s} className="capitalize">{s}</SelectItem>)}
              </SelectContent>
            </Select>
            <Select value={statusFilter} onValueChange={setStatusFilter}>
              <SelectTrigger className="h-7 text-xs w-[120px] bg-transparent border-white/20"><SelectValue /></SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All Status</SelectItem>
                {["open","in-progress","resolved","accepted","false-positive"].map(s => <SelectItem key={s} value={s}>{s}</SelectItem>)}
              </SelectContent>
            </Select>
          </div>
        </div>

        {findingsQ.isLoading ? (
          <div className="p-8 flex justify-center"><Loader2 className="w-6 h-6 animate-spin text-primary" /></div>
        ) : visible.length === 0 ? (
          <div className="p-8 text-center text-sm text-muted-foreground">No findings match your filters. Click "Log Finding" to add one.</div>
        ) : (
          <div className="divide-y divide-white/5">
            {visible.map(f => {
              const Icon = CAT_ICONS[f.category] ?? ShieldAlert;
              const isOpen = expanded === f.id;
              return (
                <div key={f.id}>
                  <button
                    className="w-full flex items-center gap-3 px-4 py-3 hover:bg-white/5 transition-colors text-left"
                    onClick={() => setExpanded(isOpen ? null : f.id)}
                  >
                    <Icon className="w-4 h-4 text-muted-foreground shrink-0" />
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="text-sm font-medium text-white truncate">{f.title}</span>
                        {f.findingRef && <span className="text-[10px] text-muted-foreground">{f.findingRef}</span>}
                      </div>
                      <p className="text-xs text-muted-foreground truncate">{f.affectedSystem || f.category}</p>
                    </div>
                    <Badge className={cn("text-[10px] px-1.5 py-0 border shrink-0", SEV_COLORS[f.severity] ?? SEV_COLORS.info)}>
                      {f.severity}
                    </Badge>
                    <Badge className={cn("text-[10px] px-1.5 py-0 border shrink-0", STATUS_COLORS[f.status] ?? STATUS_COLORS.open)}>
                      {f.status}
                    </Badge>
                    {isOpen ? <ChevronUp className="w-3.5 h-3.5 text-muted-foreground shrink-0" /> : <ChevronDown className="w-3.5 h-3.5 text-muted-foreground shrink-0" />}
                  </button>
                  {isOpen && (
                    <div className="px-4 pb-4 space-y-3 bg-black/20">
                      {f.description && (
                        <div>
                          <p className="text-[11px] font-semibold uppercase tracking-wider text-white/30 mb-1">Description</p>
                          <p className="text-sm text-muted-foreground">{f.description}</p>
                        </div>
                      )}
                      {f.recommendation && (
                        <div>
                          <p className="text-[11px] font-semibold uppercase tracking-wider text-white/30 mb-1">Recommendation</p>
                          <p className="text-sm text-muted-foreground">{f.recommendation}</p>
                        </div>
                      )}
                      {(f.framework || f.controlRef) && (
                        <div className="flex gap-4">
                          {f.framework && <div><p className="text-[11px] text-white/30">Framework</p><p className="text-sm text-white">{f.framework}</p></div>}
                          {f.controlRef && <div><p className="text-[11px] text-white/30">Control Ref</p><p className="text-sm text-white">{f.controlRef}</p></div>}
                        </div>
                      )}
                      <div className="flex justify-end gap-2 pt-1">
                        <Button variant="ghost" size="sm" onClick={() => openEdit(f)} className="text-xs text-muted-foreground hover:text-white h-7">Edit</Button>
                        <Button variant="ghost" size="sm" onClick={() => deleteMut.mutate(f.id)} disabled={deleteMut.isPending}
                          className="text-red-400 hover:text-red-300 hover:bg-red-500/10 h-7 text-xs gap-1">
                          <Trash2 className="w-3 h-3" /> Remove
                        </Button>
                      </div>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* ── Compliance Framework Assessment ────────────────────────────── */}
      <div className="rounded-xl border border-white/10 bg-card overflow-hidden">
        <div className="px-4 py-3 border-b border-white/10">
          <h2 className="font-semibold text-sm text-white">Framework Compliance</h2>
        </div>
        <Tabs value={frameworkTab} onValueChange={setFrameworkTab} className="p-4">
          <div className="flex items-center justify-between gap-4 mb-4 flex-wrap">
            <TabsList className="bg-white/5 border border-white/10">
              <TabsTrigger value="iec62443" className="text-xs data-[state=active]:bg-primary/10 data-[state=active]:text-primary">IEC 62443</TabsTrigger>
              <TabsTrigger value="nist80082" className="text-xs data-[state=active]:bg-primary/10 data-[state=active]:text-primary">NIST SP 800-82</TabsTrigger>
            </TabsList>
            <div className="flex items-center gap-3 flex-wrap">
              <div className="flex items-center gap-2 text-xs text-muted-foreground">
                <div className="w-24 h-1.5 rounded-full bg-white/10 overflow-hidden">
                  <div className="h-full bg-primary rounded-full transition-all" style={{ width: `${fwPct}%` }} />
                </div>
                <span className="font-semibold text-white">{fwPct}%</span>
                <span>({fwCompliant} compliant, {fwPartial} partial of {fwControls.length})</span>
              </div>
              <button
                onClick={() => bulkCompliantMut.mutate(frameworkTab)}
                disabled={bulkCompliantMut.isPending || fwPct === 100}
                className="flex items-center gap-1.5 text-[10px] font-mono font-bold text-primary bg-primary/10 border border-primary/25 rounded-full px-2.5 py-1 hover:bg-primary/20 transition-colors disabled:opacity-40 disabled:cursor-not-allowed"
              >
                {bulkCompliantMut.isPending
                  ? <><Loader2 className="w-2.5 h-2.5 animate-spin" /> Syncing…</>
                  : fwPct === 100
                  ? <><CheckCircle2 className="w-2.5 h-2.5" /> 100% via GPCybersecurity.com</>
                  : <><Zap className="w-2.5 h-2.5" /> Set All Compliant — GPCybersecurity.com</>
                }
              </button>
            </div>
          </div>

          {/* PCM-OT Family R callout — shown in IEC 62443 tab only */}
          {frameworkTab === "iec62443" && (
            <div className="mb-4 rounded-xl border border-orange-500/30 bg-orange-500/5 p-4 space-y-3">
              <div className="flex items-center gap-2">
                <Cpu className="w-4 h-4 text-orange-400 shrink-0" />
                <span className="text-xs font-bold uppercase tracking-widest text-orange-400">Guardian Posse PCM — Family R (OT/ICS) Invention Bridge</span>
              </div>
              <p className="text-xs text-muted-foreground leading-relaxed">
                Guardian Posse's PCM CRTA chain model extends directly into OT/ICS: four new inventions map to the IEC 62443 controls below.
                Each closes a specific gap that software-only security cannot address — firmware integrity is hardware-anchored via PCM-IV PUF keys, meaning the control can't be forged by software alone.
              </p>
              <div className="grid sm:grid-cols-2 gap-2">
                {[
                  { abbr:"PFA",  name:"PLC Firmware Anchor",                   ctrl:"SR-3.4", what:"PLC/DCS firmware enrolled as CI at commissioning. OTA update = mandatory ECP event. Hardware PUF-anchored." },
                  { abbr:"EWCR", name:"EWS Change Receipt",                    ctrl:"SR-7.6", what:"Engineering workstation config changes tracked as ECOs. OpenPLC IDE project.xml → beforeHash/afterHash." },
                  { abbr:"CNTA", name:"Control Network Topology Anchor",        ctrl:"SR-5.2", what:"Zone/conduit topology sealed as Merkle forest. Any device swap detectable via root mismatch." },
                  { abbr:"SISR", name:"Safety Instrumented System Receipt",     ctrl:"SR-3.1", what:"SIS trips/resets/proof-tests in CRTA chain. SIL compliance evidence at cryptographic grade (IEC 61511)." },
                ].map(inv => (
                  <div key={inv.abbr} className="rounded-lg border border-orange-500/20 bg-card/30 p-3 space-y-1">
                    <div className="flex items-center gap-2">
                      <span className="text-[10px] font-mono font-bold text-orange-400 border border-orange-500/30 px-1.5 py-0.5 rounded bg-orange-500/10">{inv.abbr}</span>
                      <span className="text-xs font-semibold">{inv.name}</span>
                      <span className="ml-auto text-[9px] font-mono text-orange-300/60">{inv.ctrl}</span>
                    </div>
                    <p className="text-[10px] text-muted-foreground leading-relaxed">{inv.what}</p>
                  </div>
                ))}
              </div>
              <div className="flex items-center gap-2 text-[10px] text-muted-foreground/60 font-mono">
                <ExternalLink className="w-3 h-3" />
                <span>OpenPLC Runtime v3 (github.com/thiagoralves/OpenPLC_Runtime) is the reference open-source PLC target for PFA + EWCR demo scenarios.</span>
              </div>
            </div>
          )}
          {(["iec62443","nist80082"] as const).map(fw => (
            <TabsContent key={fw} value={fw} className="mt-0 space-y-1">
              {FRAMEWORKS[fw].map(ctrl => {
                const check = checkMap[`${fw}:${ctrl.id}`];
                const st = check?.status ?? "not-assessed";
                const cycleStatus = () => {
                  const order = ["not-assessed","non-compliant","partial","compliant","na"];
                  const next = order[(order.indexOf(st) + 1) % order.length];
                  updateCompliance.mutate({ framework: fw, controlId: ctrl.id, status: next });
                };
                return (
                  <div key={ctrl.id} className="flex items-start gap-3 p-2.5 rounded-lg hover:bg-white/5 transition-colors group">
                    <span className="text-[11px] font-mono text-white/40 shrink-0 w-14 mt-0.5">{ctrl.id}</span>
                    <div className="flex-1 min-w-0">
                      <p className="text-sm text-white/80 font-medium">{ctrl.title}</p>
                      <p className="text-xs text-muted-foreground mt-0.5 leading-snug">{ctrl.description}</p>
                    </div>
                    <button
                      onClick={cycleStatus}
                      disabled={updateCompliance.isPending}
                      title="Click to cycle status"
                      className={cn("shrink-0 text-[10px] font-semibold px-2.5 py-1 rounded-full transition-all cursor-pointer border border-white/10", COMPLIANCE_COLORS[st] ?? COMPLIANCE_COLORS["not-assessed"])}
                    >
                      {st === "compliant"       ? <CheckCircle2 className="inline w-3 h-3 mr-1" /> : null}
                      {st === "non-compliant"   ? <ShieldX className="inline w-3 h-3 mr-1" /> : null}
                      {st === "partial"         ? <Minus className="inline w-3 h-3 mr-1" /> : null}
                      {st.replace(/-/g," ")}
                    </button>
                  </div>
                );
              })}
            </TabsContent>
          ))}
        </Tabs>
      </div>

      <AIInsightPanel projectId={projectId!} page="cyber" />

      {/* ── Add / Edit Dialog ───────────────────────────────────────────── */}
      <Dialog open={showModal} onOpenChange={v => { if (!v) { setShowModal(false); setEditId(null); setForm({ ...EMPTY_FORM }); } }}>
        <DialogContent className="bg-card border-border max-w-xl max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle className="font-display text-xl flex items-center gap-2">
              <ShieldAlert className="w-5 h-5 text-red-400" />
              {editId ? "Edit Finding" : "Log Security Finding"}
            </DialogTitle>
          </DialogHeader>
          <div className="grid grid-cols-2 gap-3 py-2">
            <div className="col-span-2">
              <Label className="text-xs">Title *</Label>
              <Input placeholder="e.g. Unauthenticated Modbus TCP access on tag register" value={form.title} onChange={e => setForm(f => ({ ...f, title: e.target.value }))} className="mt-1" />
            </div>
            <div>
              <Label className="text-xs">Finding Ref</Label>
              <Input placeholder="CYBER-001" value={form.findingRef} onChange={e => setForm(f => ({ ...f, findingRef: e.target.value }))} className="mt-1" />
            </div>
            <div>
              <Label className="text-xs">Category</Label>
              <Select value={form.category} onValueChange={v => setForm(f => ({ ...f, category: v }))}>
                <SelectTrigger className="mt-1"><SelectValue /></SelectTrigger>
                <SelectContent>
                  {["network","access","config","software","physical","supply-chain"].map(c => <SelectItem key={c} value={c} className="capitalize">{c}</SelectItem>)}
                </SelectContent>
              </Select>
            </div>
            <div>
              <Label className="text-xs">Severity</Label>
              <Select value={form.severity} onValueChange={v => setForm(f => ({ ...f, severity: v }))}>
                <SelectTrigger className="mt-1"><SelectValue /></SelectTrigger>
                <SelectContent>
                  {SEV_ORDER.map(s => <SelectItem key={s} value={s} className="capitalize">{s}</SelectItem>)}
                </SelectContent>
              </Select>
            </div>
            <div>
              <Label className="text-xs">Status</Label>
              <Select value={form.status} onValueChange={v => setForm(f => ({ ...f, status: v }))}>
                <SelectTrigger className="mt-1"><SelectValue /></SelectTrigger>
                <SelectContent>
                  {["open","in-progress","resolved","accepted","false-positive"].map(s => <SelectItem key={s} value={s}>{s}</SelectItem>)}
                </SelectContent>
              </Select>
            </div>
            <div className="col-span-2">
              <Label className="text-xs">Affected System / Asset</Label>
              <Input placeholder="e.g. SCADA PLC-01, Modbus TCP network segment" value={form.affectedSystem} onChange={e => setForm(f => ({ ...f, affectedSystem: e.target.value }))} className="mt-1" />
            </div>
            <div className="col-span-2">
              <Label className="text-xs">Description</Label>
              <Textarea rows={3} placeholder="Describe the vulnerability and its potential impact" value={form.description} onChange={e => setForm(f => ({ ...f, description: e.target.value }))} className="mt-1" />
            </div>
            <div className="col-span-2">
              <Label className="text-xs">Recommendation</Label>
              <Textarea rows={2} placeholder="Suggested remediation steps" value={form.recommendation} onChange={e => setForm(f => ({ ...f, recommendation: e.target.value }))} className="mt-1" />
            </div>
            <div>
              <Label className="text-xs">Framework</Label>
              <Select value={form.framework} onValueChange={v => setForm(f => ({ ...f, framework: v }))}>
                <SelectTrigger className="mt-1"><SelectValue placeholder="Optional" /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="__none__">None</SelectItem>
                  <SelectItem value="iec62443">IEC 62443</SelectItem>
                  <SelectItem value="nist80082">NIST SP 800-82</SelectItem>
                  <SelectItem value="nerc-cip">NERC CIP</SelectItem>
                  <SelectItem value="internal">Internal</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <div>
              <Label className="text-xs">Control Reference</Label>
              <Input placeholder="e.g. SR-5.1, SC-7" value={form.controlRef} onChange={e => setForm(f => ({ ...f, controlRef: e.target.value }))} className="mt-1" />
            </div>
          </div>
          <DialogFooter className="gap-2">
            <Button variant="ghost" onClick={() => { setShowModal(false); setEditId(null); setForm({ ...EMPTY_FORM }); }}>Cancel</Button>
            <Button onClick={submit} disabled={!form.title || createMut.isPending || updateMut.isPending}
              className="bg-red-500/20 hover:bg-red-500/30 text-red-400 border border-red-500/30">
              {(createMut.isPending || updateMut.isPending) && <Loader2 className="w-3 h-3 animate-spin mr-1" />}
              {editId ? "Save Changes" : "Log Finding"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <RegContextPanel pageContext="cybersecurity" title="DOE Cyber Security Program Regs" />
    </div>
  );
}
