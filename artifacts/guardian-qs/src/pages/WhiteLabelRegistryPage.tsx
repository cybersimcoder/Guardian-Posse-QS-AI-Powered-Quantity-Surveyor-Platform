/**
 * White Label Registry — /white-label-registry
 *
 * Config-driven partner management dashboard. Register a new white label
 * partner and the platform auto-adds them to the Apps nav and shows a
 * scaffold checklist for creating their branded artifact.
 */
import { useState, useEffect, useCallback } from "react";
import { motion, AnimatePresence } from "framer-motion";
import {
  Building2, Plus, ExternalLink, CheckCircle2, Clock,
  Archive, Edit2, X, Globe, ShieldCheck, Cpu,
  ChevronRight, AlertCircle, Loader2, Copy, Check,
  FileCode2, Package, Users,
} from "lucide-react";
import { apiHeaders, getApiBase } from "@/lib/api";

// ── Types ─────────────────────────────────────────────────────────────────────
interface WLPartner {
  id: number;
  slug: string;
  name: string;
  abbrev: string;
  tagline: string;
  description: string;
  website: string;
  logo_svg: string | null;
  primary_color: string;
  secondary_color: string;
  bg_color: string;
  licensed_modules: string[];
  compliance_frameworks: string[];
  pi_nodes: string[];
  desktop_nodes: string[];
  contact_name: string | null;
  contact_email: string | null;
  status: "active" | "onboarding" | "prospect" | "archived";
  artifact_path: string | null;
  crm_company_id: number | null;
  notes: string | null;
  created_at: string;
}

const STATUS_CONFIG = {
  active:     { label: "Active",     color: "#22c55e", bg: "rgba(34,197,94,0.12)"  },
  onboarding: { label: "Onboarding", color: "#f59e0b", bg: "rgba(245,158,11,0.12)" },
  prospect:   { label: "Prospect",   color: "#60a5fa", bg: "rgba(96,165,250,0.12)" },
  archived:   { label: "Archived",   color: "#64748b", bg: "rgba(100,116,139,0.1)" },
};

const DEFAULT_MODULES = [
  "CMMC L2 Evidence", "Verified Legal AI", "Forward Plan Engine",
  "Spend Forensics", "Sovereign Desktop Agent", "AI Governance Evidence",
  "Talent Scout", "VeriGate CRTA", "SpiderClaw Compliance",
];
const DEFAULT_FRAMEWORKS = [
  "CMMC L2", "NIST 800-171", "NRC / DOE Regulatory",
  "DCAA Audit", "OT / ICS / SCADA", "AI Governance",
  "FedRAMP", "HIPAA", "NERC CIP",
];

// ── Partner logo mark ─────────────────────────────────────────────────────────
function LogoMark({ abbrev, primaryColor, bgColor, size = 44 }: {
  abbrev: string; primaryColor: string; bgColor: string; size?: number;
}) {
  return (
    <svg width={size} height={size} viewBox="0 0 44 44" fill="none" xmlns="http://www.w3.org/2000/svg">
      <circle cx="22" cy="22" r="21" stroke={primaryColor} strokeWidth="2" fill={bgColor} />
      <text x="22" y="29" textAnchor="middle" fontSize={abbrev.length > 2 ? "11" : "14"}
            fontWeight="800" fill={primaryColor} fontFamily="Inter, Arial, sans-serif">
        {abbrev.slice(0, 3)}
      </text>
    </svg>
  );
}

// ── Status badge ──────────────────────────────────────────────────────────────
function StatusBadge({ status }: { status: WLPartner["status"] }) {
  const cfg = STATUS_CONFIG[status] ?? STATUS_CONFIG.onboarding;
  return (
    <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold uppercase tracking-wider"
          style={{ color: cfg.color, background: cfg.bg }}>
      <span className="w-1.5 h-1.5 rounded-full" style={{ background: cfg.color }} />
      {cfg.label}
    </span>
  );
}

// ── Scaffold checklist (shown for new / onboarding partners) ─────────────────
function ScaffoldChecklist({ partner }: { partner: WLPartner }) {
  const [copied, setCopied] = useState<string | null>(null);
  const copy = (text: string, key: string) => {
    navigator.clipboard.writeText(text).then(() => {
      setCopied(key);
      setTimeout(() => setCopied(null), 2000);
    });
  };

  const slugCmd = `pnpm exec tsx scripts/scaffold-white-label.ts ${partner.slug}`;

  const steps = [
    {
      id: "artifact",
      done: !!partner.artifact_path,
      label: "Branded artifact created",
      hint: `Create artifacts/${partner.slug}/ (copy from brown-federal-services)`,
      code: `cp -r artifacts/brown-federal-services artifacts/${partner.slug}`,
    },
    {
      id: "nav",
      done: !!partner.artifact_path,
      label: "Added to Apps nav",
      hint: "Appears automatically once artifact_path is set in the registry",
    },
    {
      id: "crm",
      done: !!partner.crm_company_id,
      label: "CRM company record created",
      hint: "Create a Company in Guardian CRM and paste the ID back here",
    },
    {
      id: "contact",
      done: !!(partner.contact_name && partner.contact_email),
      label: "Primary contact recorded",
      hint: "Set contact_name and contact_email via PATCH",
    },
    {
      id: "pi",
      done: partner.pi_nodes.length > 0,
      label: "Pi deployment scoped",
      hint: "Assign which SovereignPi nodes this partner will deploy",
    },
  ];

  const done = steps.filter(s => s.done).length;

  return (
    <div className="mt-4 rounded-xl border border-[#1e2240] bg-[#080c14] p-5">
      <div className="flex items-center justify-between mb-4">
        <p className="text-white font-semibold text-sm">Onboarding Checklist</p>
        <span className="text-xs text-slate-500 font-mono">{done}/{steps.length} complete</span>
      </div>

      {/* Progress bar */}
      <div className="w-full h-1 rounded-full bg-[#1e2240] mb-5">
        <div className="h-1 rounded-full bg-[#1A6FD6] transition-all"
             style={{ width: `${(done / steps.length) * 100}%` }} />
      </div>

      <div className="space-y-3">
        {steps.map(s => (
          <div key={s.id} className="flex items-start gap-3">
            <div className="mt-0.5 shrink-0">
              {s.done
                ? <CheckCircle2 className="w-4 h-4 text-emerald-400" />
                : <div className="w-4 h-4 rounded-full border-2 border-slate-600" />}
            </div>
            <div className="flex-1 min-w-0">
              <p className={`text-sm ${s.done ? "text-slate-500 line-through" : "text-slate-200"}`}>
                {s.label}
              </p>
              {!s.done && s.hint && (
                <p className="text-xs text-slate-600 mt-0.5">{s.hint}</p>
              )}
              {!s.done && s.code && (
                <div className="mt-2 flex items-center gap-2 rounded-lg bg-[#0d1117] border border-[#1e2240] px-3 py-2">
                  <code className="text-xs text-slate-300 font-mono flex-1 break-all">{s.code}</code>
                  <button onClick={() => copy(s.code!, s.id)}
                          className="shrink-0 text-slate-500 hover:text-slate-300 transition-colors">
                    {copied === s.id
                      ? <Check className="w-3.5 h-3.5 text-emerald-400" />
                      : <Copy className="w-3.5 h-3.5" />}
                  </button>
                </div>
              )}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

// ── Partner card ──────────────────────────────────────────────────────────────
function PartnerCard({ partner, onEdit }: { partner: WLPartner; onEdit: (p: WLPartner) => void }) {
  const [expanded, setExpanded] = useState(false);

  return (
    <motion.div
      layout
      initial={{ opacity: 0, y: 16 }}
      animate={{ opacity: 1, y: 0 }}
      className="rounded-xl border border-[#1e2240] bg-[#0a0d1a] overflow-hidden"
    >
      {/* Header */}
      <div className="flex items-start gap-4 p-5">
        <LogoMark
          abbrev={partner.abbrev || partner.name.slice(0, 2)}
          primaryColor={partner.primary_color}
          bgColor={partner.bg_color}
        />
        <div className="flex-1 min-w-0">
          <div className="flex items-center gap-2 flex-wrap">
            <span className="text-white font-bold text-base">{partner.name}</span>
            <StatusBadge status={partner.status} />
          </div>
          <p className="text-slate-400 text-xs mt-1 leading-relaxed">{partner.tagline}</p>
          <div className="flex items-center gap-3 mt-2 flex-wrap">
            {partner.website && (
              <a href={partner.website} target="_blank" rel="noreferrer"
                 className="flex items-center gap-1 text-[10px] text-slate-500 hover:text-[#1A6FD6] transition-colors">
                <Globe className="w-3 h-3" />{partner.website.replace(/^https?:\/\//, "")}
              </a>
            )}
            {partner.artifact_path && (
              <a href={partner.artifact_path} target="_blank" rel="noreferrer"
                 className="flex items-center gap-1 text-[10px] text-[#1A6FD6] hover:underline">
                <ExternalLink className="w-3 h-3" />View Artifact
              </a>
            )}
            {partner.contact_email && (
              <span className="text-[10px] text-slate-500">
                <Users className="w-3 h-3 inline mr-1" />{partner.contact_name ?? partner.contact_email}
              </span>
            )}
          </div>
        </div>
        <div className="flex items-center gap-2 shrink-0">
          <button onClick={() => onEdit(partner)}
                  className="p-1.5 rounded-lg border border-[#1e2240] text-slate-500 hover:text-white hover:border-slate-600 transition-colors">
            <Edit2 className="w-3.5 h-3.5" />
          </button>
          <button onClick={() => setExpanded(v => !v)}
                  className="p-1.5 rounded-lg border border-[#1e2240] text-slate-500 hover:text-white hover:border-slate-600 transition-colors">
            <ChevronRight className={`w-3.5 h-3.5 transition-transform ${expanded ? "rotate-90" : ""}`} />
          </button>
        </div>
      </div>

      {/* Tags row */}
      <div className="px-5 pb-4 flex flex-wrap gap-1.5">
        {partner.compliance_frameworks.slice(0, 4).map(f => (
          <span key={f} className="px-2 py-0.5 rounded-full text-[10px] font-mono border border-[#1e2240] text-slate-400">
            <ShieldCheck className="w-2.5 h-2.5 inline mr-1" style={{ color: partner.primary_color }} />
            {f}
          </span>
        ))}
        {partner.compliance_frameworks.length > 4 && (
          <span className="px-2 py-0.5 rounded-full text-[10px] font-mono border border-[#1e2240] text-slate-500">
            +{partner.compliance_frameworks.length - 4} more
          </span>
        )}
        {partner.pi_nodes.length > 0 && (
          <span className="px-2 py-0.5 rounded-full text-[10px] font-mono border border-[#1e2240] text-slate-500">
            <Cpu className="w-2.5 h-2.5 inline mr-1 text-slate-500" />
            {partner.pi_nodes.length} Pi node{partner.pi_nodes.length > 1 ? "s" : ""}
          </span>
        )}
      </div>

      {/* Expanded detail */}
      <AnimatePresence>
        {expanded && (
          <motion.div
            initial={{ height: 0, opacity: 0 }}
            animate={{ height: "auto", opacity: 1 }}
            exit={{ height: 0, opacity: 0 }}
            className="overflow-hidden border-t border-[#1e2240]"
          >
            <div className="p-5 space-y-4">
              {partner.description && (
                <p className="text-slate-400 text-sm leading-relaxed">{partner.description}</p>
              )}

              {partner.licensed_modules.length > 0 && (
                <div>
                  <p className="text-xs font-semibold text-slate-500 uppercase tracking-wider mb-2">Licensed Modules</p>
                  <div className="flex flex-wrap gap-1.5">
                    {partner.licensed_modules.map(m => (
                      <span key={m} className="px-2 py-0.5 rounded bg-[#111827] border border-[#1e2240] text-[10px] text-slate-300">
                        <Package className="w-2.5 h-2.5 inline mr-1" style={{ color: partner.primary_color }} />
                        {m}
                      </span>
                    ))}
                  </div>
                </div>
              )}

              {partner.pi_nodes.length > 0 && (
                <div>
                  <p className="text-xs font-semibold text-slate-500 uppercase tracking-wider mb-2">Scoped Pi Nodes</p>
                  <div className="flex flex-wrap gap-1.5">
                    {partner.pi_nodes.map(n => (
                      <span key={n} className="px-2 py-0.5 rounded bg-[#111827] border border-[#1e2240] text-[10px] font-mono text-slate-300">
                        <Cpu className="w-2.5 h-2.5 inline mr-1" style={{ color: partner.primary_color }} />
                        {n}
                      </span>
                    ))}
                  </div>
                </div>
              )}

              {(partner.status === "onboarding" || partner.status === "prospect") && (
                <ScaffoldChecklist partner={partner} />
              )}

              {partner.notes && (
                <div className="rounded-lg bg-[#111827] border border-[#1e2240] p-3">
                  <p className="text-xs text-slate-500 font-semibold uppercase tracking-wider mb-1">Notes</p>
                  <p className="text-xs text-slate-400 leading-relaxed whitespace-pre-line">{partner.notes}</p>
                </div>
              )}
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </motion.div>
  );
}

// ── Register / edit form slide-over ──────────────────────────────────────────
function PartnerForm({
  initial, onClose, onSaved,
}: {
  initial?: WLPartner | null;
  onClose: () => void;
  onSaved: () => void;
}) {
  const editing = !!initial;
  const [saving, setSaving] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  const [form, setForm] = useState({
    slug:         initial?.slug ?? "",
    name:         initial?.name ?? "",
    abbrev:       initial?.abbrev ?? "",
    tagline:      initial?.tagline ?? "",
    description:  initial?.description ?? "",
    website:      initial?.website ?? "",
    primary_color: initial?.primary_color ?? "#1A6FD6",
    bg_color:     initial?.bg_color ?? "#050D1A",
    contact_name:  initial?.contact_name ?? "",
    contact_email: initial?.contact_email ?? "",
    artifact_path: initial?.artifact_path ?? "",
    notes:        initial?.notes ?? "",
    status:       initial?.status ?? "prospect" as WLPartner["status"],
    licensed_modules: (initial?.licensed_modules ?? []).join("\n"),
    compliance_frameworks: (initial?.compliance_frameworks ?? []).join("\n"),
    pi_nodes:     (initial?.pi_nodes ?? []).join("\n"),
    desktop_nodes: (initial?.desktop_nodes ?? []).join("\n"),
  });

  const set = (k: string, v: string) => setForm(f => ({ ...f, [k]: v }));

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    setErr(null);
    const base = getApiBase();
    const payload = {
      ...form,
      licensed_modules:      form.licensed_modules.split("\n").map(s => s.trim()).filter(Boolean),
      compliance_frameworks: form.compliance_frameworks.split("\n").map(s => s.trim()).filter(Boolean),
      pi_nodes:              form.pi_nodes.split("\n").map(s => s.trim()).filter(Boolean),
      desktop_nodes:         form.desktop_nodes.split("\n").map(s => s.trim()).filter(Boolean),
    };
    try {
      const r = await fetch(
        `${base}/api/white-label-registry${editing ? `/${initial!.slug}` : ""}`,
        {
          method: editing ? "PATCH" : "POST",
          headers: apiHeaders(),
          body: JSON.stringify(payload),
        },
      );
      if (!r.ok) {
        const d = await r.json().catch(() => null) as { error?: string } | null;
        throw new Error(d?.error ?? "Save failed");
      }
      onSaved();
    } catch (e) {
      setErr(e instanceof Error ? e.message : "Save failed");
    } finally {
      setSaving(false);
    }
  }

  const Field = ({ label, name, type = "text", placeholder = "" }: {
    label: string; name: string; type?: string; placeholder?: string;
  }) => (
    <div>
      <label className="block text-xs font-semibold text-slate-400 uppercase tracking-wider mb-1.5">{label}</label>
      <input
        type={type}
        value={(form as Record<string, string>)[name]}
        onChange={e => set(name, e.target.value)}
        placeholder={placeholder}
        className="w-full rounded-lg bg-[#0d1117] border border-[#1e2240] text-white text-sm px-3 py-2.5
                   placeholder-slate-600 focus:outline-none focus:border-[#1A6FD6] transition-colors"
      />
    </div>
  );

  const Textarea = ({ label, name, placeholder = "", rows = 3 }: {
    label: string; name: string; placeholder?: string; rows?: number;
  }) => (
    <div>
      <label className="block text-xs font-semibold text-slate-400 uppercase tracking-wider mb-1.5">{label}</label>
      <textarea
        value={(form as Record<string, string>)[name]}
        onChange={e => set(name, e.target.value)}
        placeholder={placeholder}
        rows={rows}
        className="w-full rounded-lg bg-[#0d1117] border border-[#1e2240] text-white text-sm px-3 py-2.5
                   placeholder-slate-600 focus:outline-none focus:border-[#1A6FD6] transition-colors resize-y"
      />
    </div>
  );

  return (
    <motion.div
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      className="fixed inset-0 z-50 flex justify-end bg-black/60 backdrop-blur-sm"
      onClick={onClose}
    >
      <motion.div
        initial={{ x: "100%" }}
        animate={{ x: 0 }}
        exit={{ x: "100%" }}
        transition={{ type: "spring", damping: 28, stiffness: 300 }}
        className="w-full max-w-lg h-full bg-[#070a12] border-l border-[#1e2240] overflow-y-auto"
        onClick={e => e.stopPropagation()}
      >
        <div className="flex items-center justify-between px-6 py-5 border-b border-[#1e2240] sticky top-0 bg-[#070a12] z-10">
          <div>
            <h2 className="text-white font-bold text-base">
              {editing ? "Edit Partner" : "Register White Label Partner"}
            </h2>
            <p className="text-slate-500 text-xs mt-0.5">
              {editing ? "Update partner configuration" : "Partner appears in the Apps nav once registered"}
            </p>
          </div>
          <button onClick={onClose} className="p-2 rounded-lg text-slate-500 hover:text-white hover:bg-white/5 transition-colors">
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={submit} className="p-6 space-y-5">
          <div className="grid grid-cols-2 gap-4">
            <Field label="Partner Name *" name="name" placeholder="Brown Federal Services" />
            <Field label="Slug *" name="slug" placeholder="brown-federal-services" />
          </div>
          <div className="grid grid-cols-2 gap-4">
            <Field label="Abbreviation" name="abbrev" placeholder="BF" />
            <div>
              <label className="block text-xs font-semibold text-slate-400 uppercase tracking-wider mb-1.5">Status</label>
              <select value={form.status} onChange={e => set("status", e.target.value)}
                      className="w-full rounded-lg bg-[#0d1117] border border-[#1e2240] text-white text-sm px-3 py-2.5
                                 focus:outline-none focus:border-[#1A6FD6] transition-colors">
                {(["prospect","onboarding","active","archived"] as const).map(s => (
                  <option key={s} value={s}>{STATUS_CONFIG[s].label}</option>
                ))}
              </select>
            </div>
          </div>
          <Field label="Tagline" name="tagline" placeholder="Federal Intelligence, Proven at Every Step" />
          <Textarea label="Description" name="description" rows={2}
                    placeholder="What this partner delivers using the GP platform…" />
          <Field label="Website" name="website" placeholder="https://brownfederalservices.com" />

          <div className="grid grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-semibold text-slate-400 uppercase tracking-wider mb-1.5">Brand Color</label>
              <div className="flex items-center gap-2">
                <input type="color" value={form.primary_color}
                       onChange={e => set("primary_color", e.target.value)}
                       className="w-10 h-10 rounded-lg border border-[#1e2240] bg-[#0d1117] cursor-pointer" />
                <input type="text" value={form.primary_color}
                       onChange={e => set("primary_color", e.target.value)}
                       className="flex-1 rounded-lg bg-[#0d1117] border border-[#1e2240] text-white text-sm px-3 py-2.5
                                  focus:outline-none focus:border-[#1A6FD6] font-mono" />
              </div>
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-400 uppercase tracking-wider mb-1.5">Background</label>
              <div className="flex items-center gap-2">
                <input type="color" value={form.bg_color}
                       onChange={e => set("bg_color", e.target.value)}
                       className="w-10 h-10 rounded-lg border border-[#1e2240] bg-[#0d1117] cursor-pointer" />
                <input type="text" value={form.bg_color}
                       onChange={e => set("bg_color", e.target.value)}
                       className="flex-1 rounded-lg bg-[#0d1117] border border-[#1e2240] text-white text-sm px-3 py-2.5
                                  focus:outline-none focus:border-[#1A6FD6] font-mono" />
              </div>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-4">
            <Field label="Contact Name" name="contact_name" placeholder="Jane Smith" />
            <Field label="Contact Email" name="contact_email" placeholder="jane@partner.com" />
          </div>

          <Field label="Artifact Path" name="artifact_path" placeholder="/brown-federal-services" />

          <Textarea label="Licensed Modules (one per line)" name="licensed_modules" rows={4}
                    placeholder={DEFAULT_MODULES.slice(0, 4).join("\n")} />
          <Textarea label="Compliance Frameworks (one per line)" name="compliance_frameworks" rows={3}
                    placeholder={DEFAULT_FRAMEWORKS.slice(0, 3).join("\n")} />
          <Textarea label="Scoped Pi Nodes (one per line)" name="pi_nodes" rows={2}
                    placeholder="FPE-HARVEST-Pi&#10;CMMC-Pi" />
          <Textarea label="Scoped Sovereign Desktop Nodes (one per line)" name="desktop_nodes" rows={2}
                    placeholder="GP-Desktop-Workstation-01" />
          <Textarea label="Notes" name="notes" rows={2} placeholder="Any internal notes about this engagement…" />

          {err && (
            <div className="flex items-center gap-2 text-rose-400 text-sm">
              <AlertCircle className="w-4 h-4 shrink-0" />{err}
            </div>
          )}

          <button type="submit" disabled={saving}
                  className="w-full flex items-center justify-center gap-2 py-3 rounded-xl
                             bg-[#1A6FD6] hover:bg-[#2680E8] disabled:opacity-50
                             text-white font-semibold text-sm transition-colors">
            {saving
              ? <><Loader2 className="w-4 h-4 animate-spin" />Saving…</>
              : <><Check className="w-4 h-4" />{editing ? "Save Changes" : "Register Partner"}</>}
          </button>
        </form>
      </motion.div>
    </motion.div>
  );
}

// ── Main page ─────────────────────────────────────────────────────────────────
export default function WhiteLabelRegistryPage() {
  const [partners, setPartners] = useState<WLPartner[]>([]);
  const [loading, setLoading] = useState(true);
  const [filter, setFilter] = useState<"all" | WLPartner["status"]>("all");
  const [showForm, setShowForm] = useState(false);
  const [editTarget, setEditTarget] = useState<WLPartner | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const r = await fetch(`${getApiBase()}/api/white-label-registry-admin`, {
        headers: apiHeaders(),
      });
      if (r.ok) {
        const d = await r.json() as { partners: WLPartner[] };
        setPartners(d.partners ?? []);
      }
    } catch { /* no-op */ } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { void load(); }, [load]);

  function openEdit(p: WLPartner) {
    setEditTarget(p);
    setShowForm(true);
  }
  function openNew() {
    setEditTarget(null);
    setShowForm(true);
  }
  function closeForm() {
    setShowForm(false);
    setEditTarget(null);
  }
  function onSaved() {
    closeForm();
    void load();
  }

  const filtered = filter === "all" ? partners : partners.filter(p => p.status === filter);
  const counts = {
    all: partners.length,
    active: partners.filter(p => p.status === "active").length,
    onboarding: partners.filter(p => p.status === "onboarding").length,
    prospect: partners.filter(p => p.status === "prospect").length,
  };

  return (
    <div className="min-h-screen bg-[#060810] text-white">
      <div className="max-w-4xl mx-auto px-6 py-10">

        {/* Header */}
        <div className="flex items-start justify-between mb-8 gap-4 flex-wrap">
          <div>
            <div className="flex items-center gap-2 mb-2">
              <Building2 className="w-5 h-5 text-[#1A6FD6]" />
              <span className="text-[10px] font-bold tracking-[0.18em] uppercase text-[#1A6FD6]">
                GP White Label Registry
              </span>
            </div>
            <h1 className="text-3xl font-bold leading-tight">Partner Registry</h1>
            <p className="text-slate-400 text-sm mt-2 max-w-xl leading-relaxed">
              Register a white label partner and the platform handles the rest — they appear in
              the Apps nav, get a scaffold checklist for their branded artifact, and their
              compliance scope is tracked here.
            </p>
          </div>
          <button onClick={openNew}
                  className="flex items-center gap-2 px-4 py-2.5 rounded-xl bg-[#1A6FD6] hover:bg-[#2680E8]
                             text-white font-semibold text-sm transition-colors shrink-0">
            <Plus className="w-4 h-4" />Register Partner
          </button>
        </div>

        {/* Stats */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 mb-6">
          {([
            ["all", "Total", counts.all],
            ["active", "Active", counts.active],
            ["onboarding", "Onboarding", counts.onboarding],
            ["prospect", "Prospect", counts.prospect],
          ] as const).map(([key, label, count]) => (
            <button key={key} onClick={() => setFilter(key)}
                    className={`rounded-xl border px-4 py-3 text-left transition-all
                                ${filter === key
                                  ? "border-[#1A6FD6]/50 bg-[#1A6FD6]/10"
                                  : "border-[#1e2240] bg-[#0a0d1a] hover:border-[#1e2240]/80"}`}>
              <p className={`text-2xl font-bold ${filter === key ? "text-[#1A6FD6]" : "text-white"}`}>{count}</p>
              <p className="text-xs text-slate-500 mt-0.5">{label}</p>
            </button>
          ))}
        </div>

        {/* Partner list */}
        {loading ? (
          <div className="flex items-center justify-center py-20 text-slate-500">
            <Loader2 className="w-5 h-5 animate-spin mr-2" />Loading registry…
          </div>
        ) : filtered.length === 0 ? (
          <div className="flex flex-col items-center justify-center py-20 text-center">
            <Building2 className="w-10 h-10 text-slate-700 mb-4" />
            <p className="text-slate-400 font-semibold">
              {filter === "all" ? "No partners registered yet" : `No ${filter} partners`}
            </p>
            <p className="text-slate-600 text-sm mt-1">
              {filter === "all"
                ? 'Click "Register Partner" to add your first white label customer'
                : "Change the filter to see other partners"}
            </p>
          </div>
        ) : (
          <div className="space-y-4">
            {filtered.map(p => (
              <PartnerCard key={p.id} partner={p} onEdit={openEdit} />
            ))}
          </div>
        )}

        {/* How the nav works */}
        <div className="mt-10 rounded-xl border border-[#1e2240] bg-[#0a0d1a] p-5">
          <div className="flex items-start gap-3">
            <FileCode2 className="w-4 h-4 text-[#1A6FD6] mt-0.5 shrink-0" />
            <div>
              <p className="text-white font-semibold text-sm mb-1">How the Apps nav stays current</p>
              <p className="text-slate-400 text-xs leading-relaxed">
                The QS Hub Apps dropdown fetches active partners from this registry at load time.
                Set a partner's <code className="text-[#1A6FD6] font-mono">artifact_path</code> and
                flip their status to <strong>Active</strong> — they appear in the menu automatically.
                No code change required.
              </p>
            </div>
          </div>
        </div>
      </div>

      {/* Form slide-over */}
      <AnimatePresence>
        {showForm && (
          <PartnerForm initial={editTarget} onClose={closeForm} onSaved={onSaved} />
        )}
      </AnimatePresence>
    </div>
  );
}
