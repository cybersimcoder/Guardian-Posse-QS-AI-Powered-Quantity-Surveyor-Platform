/**
 * InstallerPi simulation page.
 *
 * This page demonstrates an illustrative installer flow only. It does not
 * produce installation media, perform signing, enroll devices, or modify
 * hardware. Real signed Pi enrollment is available from the Pi Fleet wizard.
 */

import { useState, useEffect, useRef, useCallback, useContext } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { Link } from "wouter";
import {
  Cpu, HardDrive, Server, Shield, CheckCircle2, Circle, Loader2,
  Terminal, ChevronRight, Lock, Zap, Package, Network, Radio,
  RotateCcw, Play, Hash, ShieldCheck, UserCheck, X, AlertTriangle,
  Building2, Mail, Briefcase, FileText,
} from "lucide-react";
import { useUser, useAuth } from "@clerk/react";
import { PiOperationsBridge } from "@/components/PiOperationsBridge";
import { API_BASE } from "@/lib/api";
import { GridClerkContext } from "@/lib/GridClerkContext";

// ── Types mirroring the backend ───────────────────────────────────────────────

type Phase = "IDLE"|"FETCHING"|"VERIFYING"|"ENCODING"|"SIGNING"|"DEPLOYING"|"COMPLETE";

interface LogLine { ts: string; level: "info"|"ok"|"warn"|"data"; msg: string }
interface Receipt {
  packageId: string; packageLabel: string;
  sha256: string; nucleusId: string; crtaRoot: string;
  sizeBytes: number; fileCount: number; signedAt: string;
  deployedTo: string[];
}
interface SessionState {
  sessionId:  string;
  status:     "running"|"complete"|"failed";
  phase:      Phase;
  phaseIndex: number;
  nodes:      string[];
  log:        LogLine[];
  receipts:   Receipt[];
  elapsedMs:  number;
}

export function isInstallerSession(value: unknown): value is SessionState {
  if (!value || typeof value !== "object") return false;
  const s = value as Record<string, unknown>;
  const record = (v: unknown): v is Record<string, unknown> => !!v && typeof v === "object";
  return typeof s.sessionId === "string" && s.sessionId.length > 0
    && typeof s.status === "string" && ["running", "complete", "failed"].includes(s.status)
    && typeof s.phase === "string" && ["IDLE", "FETCHING", "VERIFYING", "ENCODING", "SIGNING", "DEPLOYING", "COMPLETE"].includes(s.phase)
    && typeof s.phaseIndex === "number" && Number.isInteger(s.phaseIndex)
    && typeof s.elapsedMs === "number" && Number.isFinite(s.elapsedMs) && s.elapsedMs >= 0
    && Array.isArray(s.nodes) && s.nodes.every(n => typeof n === "string")
    && Array.isArray(s.log) && s.log.every(l => record(l)
      && typeof l.ts === "string" && typeof l.msg === "string"
      && typeof l.level === "string" && ["info", "ok", "warn", "data"].includes(l.level))
    && Array.isArray(s.receipts) && s.receipts.every(r => record(r)
      && ["packageId", "packageLabel", "sha256", "nucleusId", "crtaRoot", "signedAt"]
        .every(key => typeof r[key] === "string")
      && typeof r.sizeBytes === "number" && Number.isFinite(r.sizeBytes)
      && typeof r.fileCount === "number" && Number.isFinite(r.fileCount)
      && Array.isArray(r.deployedTo) && r.deployedTo.every(n => typeof n === "string"));
}

interface PackageDeliveryTarget {
  platform: string;
  architecture: string;
  format: string;
  readinessLabel: string;
  verification?: {
    status: "signed-customer-release"|"unsigned-developer-build"|"source-preview"|"unavailable";
    customerReady: boolean;
    keyId?: string;
    signatureClass?: string;
    missingPrerequisites?: string[];
  };
}

interface PackageDelivery {
  version: string;
  targets: PackageDeliveryTarget[];
}

interface GovernedTrainingCandidate {
  candidateId: string;
  status: string;
  manifestSha256?: string;
  approvalReceiptSha256?: string;
  statement?: string;
}


// ── Package catalogue (matches backend) ───────────────────────────────────────

const PACKAGES = [
  {
    id: "nucleus-sdk", label: "Nucleus SDK", Icon: Cpu,
    color: "#00E5FF", glow: "rgba(0,229,255,0.18)",
    description: "Encoder (7340) · Decoder (7341) · Codebook · Field Server · Key Ring",
    patents: ["GP-NP-61","GP-NP-62","GP-NP-63","GP-NP-64"],
    files: [
      { name: "nucleus-encoder",      sizeKb: 4_820 },
      { name: "nucleus-decoder",      sizeKb: 4_603 },
      { name: "nucleus-codebook.bin", sizeKb: 2_456 },
      { name: "nucleus-field-server", sizeKb: 3_180 },
      { name: "nucleus-key-ring",     sizeKb: 3_141 },
    ],
    totalMb: 18.2,
  },
  {
    id: "platform-hub", label: "Platform Hub", Icon: Network,
    color: "#10B981", glow: "rgba(16,185,129,0.18)",
    description: "First-boot Reg · Telemetry Relay · ARCS Certifier · Watchdog · USB Watcher",
    patents: ["GP-NP-88","GP-NP-95","GP-NP-97"],
    files: [
      { name: "hub-registration.sh",  sizeKb:  128 },
      { name: "hub-telemetry-relay",  sizeKb: 1_280 },
      { name: "hub-arcs-certifier",   sizeKb: 2_048 },
      { name: "hub-watchdog.sh",      sizeKb:   64 },
      { name: "hub-usb-watcher.sh",   sizeKb:   96 },
      { name: "hub.env.template",     sizeKb:    8 },
    ],
    totalMb: 4.8,
  },
  {
    id: "gpos-stack", label: "GP OS Pi Stack", Icon: Shield,
    color: "#A78BFA", glow: "rgba(167,139,250,0.18)",
    description: "RTOS Kernel · VeriGate A+B · CRTA Daemon · ML-KEM-768 · Sovereign Composer",
    patents: ["GP-NP-88","GP-NP-98","GP-NP-100","GP-NP-105"],
    files: [
      { name: "gpos-kernel.img",           sizeKb: 14_336 },
      { name: "gpos-verigate",             sizeKb:  3_584 },
      { name: "gpos-crta-daemon",          sizeKb:  2_816 },
      { name: "gpos-pq-layer",             sizeKb:  4_096 },
      { name: "gpos-sovereign-composer",   sizeKb:  3_072 },
      { name: "gpos-syscall-filter.bpf",   sizeKb:    256 },
    ],
    totalMb: 31.7,
  },
] as const;

type BasePackage = typeof PACKAGES[number];
type PackageWithDelivery = BasePackage & {
  delivery?: PackageDelivery;
};

const PHASES: Phase[] = ["IDLE","FETCHING","VERIFYING","ENCODING","SIGNING","DEPLOYING","COMPLETE"];

const PHASE_META: Record<Phase, { label: string; sub: string; color: string }> = {
  IDLE:      { label: "Ready",     sub: "Enclave standing by",                     color: "#6B7280" },
  FETCHING:  { label: "Demo fetch",  sub: "Illustrative phase — no media is downloaded", color: "#60A5FA" },
  VERIFYING: { label: "Demo verify", sub: "Illustrative phase — no files are verified", color: "#FBBF24" },
  ENCODING:  { label: "Demo encode", sub: "Illustrative phase — no payload is encoded", color: "#00E5FF" },
  SIGNING:   { label: "Demo signing", sub: "Illustrative phase — no signatures are produced", color: "#10B981" },
  DEPLOYING: { label: "Demo deploy", sub: "Illustrative phase — no Pi is contacted", color: "#A78BFA" },
  COMPLETE:  { label: "Simulation complete", sub: "No media written or devices changed", color: "#34D399" },
};

const LOG_COLORS: Record<string, string> = {
  info: "#94A3B8",
  ok:   "#34D399",
  warn: "#FBBF24",
  data: "#00E5FF",
};

function fmtSize(bytes: number) {
  if (bytes >= 1_048_576) return `${(bytes/1_048_576).toFixed(1)} MB`;
  return `${(bytes/1024).toFixed(0)} KB`;
}
function fmtMs(ms: number) {
  if (ms >= 60_000) return `${(ms/60_000).toFixed(1)}m`;
  return `${(ms/1000).toFixed(1)}s`;
}
function apiErrorMessage(body: unknown, fallback: string) {
  if (typeof body !== "object" || body === null) return fallback;
  const response = body as { error?: unknown; message?: unknown };
  if (typeof response.error === "string" && response.error) return response.error;
  if (typeof response.message === "string" && response.message) return response.message;
  return fallback;
}

// ── Phase Ring SVG ────────────────────────────────────────────────────────────

const RING_PHASES: Phase[] = ["FETCHING","VERIFYING","ENCODING","SIGNING","DEPLOYING","COMPLETE"];
const CX = 80, CY = 80, R = 60, STROKE = 8;
const CIRC = 2 * Math.PI * R;
const SEG = CIRC / RING_PHASES.length;

function PhaseRing({ phase }: { phase: Phase }) {
  const activeIdx = RING_PHASES.indexOf(phase as any);
  return (
    <svg width={160} height={160} className="select-none">
      {/* track */}
      <circle cx={CX} cy={CY} r={R} fill="none" stroke="rgba(255,255,255,0.06)" strokeWidth={STROKE} />

      {/* segments */}
      {RING_PHASES.map((p, i) => {
        const done    = i < activeIdx;
        const active  = i === activeIdx;
        const offset  = CIRC - SEG * i - SEG * 0.85;
        const color   = active  ? PHASE_META[p].color
                      : done    ? "#10B981"
                      :           "rgba(255,255,255,0.08)";
        const width   = active ? STROKE + 3 : STROKE;
        return (
          <circle
            key={p}
            cx={CX} cy={CY} r={R}
            fill="none"
            stroke={color}
            strokeWidth={width}
            strokeDasharray={`${SEG * 0.78} ${CIRC - SEG * 0.78}`}
            strokeDashoffset={offset}
            strokeLinecap="round"
            style={{ transform: "rotate(-90deg)", transformOrigin: `${CX}px ${CY}px`,
                     filter: active ? `drop-shadow(0 0 6px ${color})` : undefined,
                     transition: "stroke 0.4s" }}
          />
        );
      })}

      {/* centre */}
      {phase === "COMPLETE" ? (
        <text x={CX} y={CY+6} textAnchor="middle" fontSize={26} fill="#34D399">✓</text>
      ) : phase === "IDLE" ? (
        <text x={CX} y={CY+5} textAnchor="middle" fontSize={11} fill="#6B7280" fontFamily="monospace">IDLE</text>
      ) : (
        <>
          <text x={CX} y={CY-4} textAnchor="middle" fontSize={9} fill="#94A3B8" fontFamily="monospace">
            {PHASE_META[phase].label.toUpperCase()}
          </text>
          <text x={CX} y={CY+10} textAnchor="middle" fontSize={8} fill={PHASE_META[phase].color} fontFamily="monospace">
            {activeIdx + 1}/{RING_PHASES.length}
          </text>
        </>
      )}
    </svg>
  );
}

// ── Node card ─────────────────────────────────────────────────────────────────

function NodeCard({ node, phase }: { node: string; phase: Phase }) {
  const done    = phase === "COMPLETE";
  const active  = phase === "DEPLOYING";
  const waiting = !active && !done;
  return (
    <div className={`rounded-xl border p-4 transition-all duration-500 ${
      done    ? "border-emerald-500/40 bg-emerald-500/8"
    : active  ? "border-violet-500/40 bg-violet-500/8 animate-pulse"
    :           "border-border/25 bg-card/30"
    }`}>
      <div className="flex items-center gap-2 mb-2">
        <Server className={`w-4 h-4 ${done ? "text-emerald-400" : active ? "text-violet-400" : "text-muted-foreground/30"}`} />
        <span className={`text-xs font-mono font-bold ${done ? "text-emerald-300" : active ? "text-violet-300" : "text-muted-foreground/40"}`}>{node}</span>
      </div>
      <div className="flex items-center gap-1.5">
        {done    && <Circle className="w-3 h-3 text-amber-300" />}
        {active  && <Loader2 className="w-3 h-3 text-violet-400 animate-spin" />}
        {waiting && <Circle className="w-3 h-3 text-muted-foreground/20" />}
        <span className={`text-[10px] font-mono ${done ? "text-emerald-400" : active ? "text-violet-300" : "text-muted-foreground/25"}`}>
          {done ? "SIMULATED" : active ? "SIMULATING" : "PENDING"}
        </span>
      </div>
    </div>
  );
}

// ── Receipt card ──────────────────────────────────────────────────────────────

function ReceiptCard({ r, idx }: { r: Receipt; idx: number }) {
  const pkg = PACKAGES.find(p => p.id === r.packageId);
  return (
    <motion.div
      initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }}
      transition={{ delay: idx * 0.15 }}
      className="rounded-xl border border-emerald-500/20 bg-emerald-500/5 p-4 space-y-2"
    >
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-2">
          {pkg && <pkg.Icon className="w-4 h-4" style={{ color: pkg.color }} />}
          <span className="text-xs font-bold" style={{ color: pkg?.color ?? "#94A3B8" }}>{r.packageLabel}</span>
        </div>
         <span className="text-[9px] font-mono text-amber-300">SIMULATED</span>
      </div>
      <div className="grid grid-cols-2 gap-x-4 gap-y-1">
        {[
          { l: "SHA-256",   v: r.sha256.slice(0,16)+"…"      },
          { l: "Nucleus ID",v: r.nucleusId                    },
          { l: "CRTA Root", v: r.crtaRoot.slice(0,16)+"…"    },
          { l: "Size",      v: fmtSize(r.sizeBytes)           },
          { l: "Files",     v: `${r.fileCount}`               },
          { l: "Nodes",     v: r.deployedTo.length.toString() },
        ].map(row => (
          <div key={row.l} className="flex flex-col">
            <span className="text-[9px] font-mono text-muted-foreground/40 uppercase tracking-wide">{row.l}</span>
            <span className="text-[10px] font-mono text-foreground/70 truncate">{row.v}</span>
          </div>
        ))}
      </div>
      <div className="flex flex-wrap gap-1 pt-1 border-t border-emerald-500/15">
        {pkg?.patents.map(p => (
          <span key={p} className="text-[8px] font-mono px-1.5 py-0.5 rounded border border-emerald-500/20 text-emerald-400/60">{p}</span>
        ))}
      </div>
    </motion.div>
  );
}

// ── Package manifest card ─────────────────────────────────────────────────────

function PkgCard({ pkg, phase, receipts }: {
  pkg: PackageWithDelivery;
  phase: Phase;
  receipts: Receipt[];
}) {
  const receipt  = receipts.find(r => r.packageId === pkg.id);
  const verified = !!receipt;
  const phaseIdx = PHASES.indexOf(phase);
  const encoding = phaseIdx >= PHASES.indexOf("ENCODING");
  const verifying = phaseIdx >= PHASES.indexOf("VERIFYING");

  return (
    <div className="rounded-xl border p-5 space-y-4 transition-all duration-500"
      style={{
        borderColor: verified ? `${pkg.color}33` : "rgba(255,255,255,0.07)",
        background:  verified ? `${pkg.glow}` : "rgba(255,255,255,0.02)",
      }}>
      <div className="flex items-start justify-between">
        <div className="flex items-center gap-3">
          <div className="w-9 h-9 rounded-lg flex items-center justify-center"
            style={{ background: `${pkg.glow}`, border: `1px solid ${pkg.color}33` }}>
            <pkg.Icon className="w-4 h-4" style={{ color: pkg.color }} />
          </div>
          <div>
            <div className="font-bold text-sm" style={{ color: verified ? pkg.color : "#94A3B8" }}>{pkg.label}</div>
            <div className="text-[9px] font-mono text-muted-foreground/40 mt-0.5">{pkg.totalMb} MB</div>
          </div>
        </div>
        {verified
          ? <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
          : verifying
          ? <Loader2 className="w-4 h-4 text-amber-400 animate-spin shrink-0" />
          : <Circle className="w-4 h-4 text-muted-foreground/20 shrink-0" />
        }
      </div>

      <div className="text-[10px] font-mono text-muted-foreground/50 leading-relaxed">{pkg.description}</div>


      {/* File list */}
      <div className="space-y-1.5">
        {pkg.files.map((f, i) => {
          const show = verifying;
          const fileVerified = verified || (encoding && i < 3);
          return (
            <motion.div key={f.name}
              initial={{ opacity: 0, x: -8 }} animate={{ opacity: show ? 1 : 0, x: show ? 0 : -8 }}
              transition={{ delay: i * 0.12 }}
              className="flex items-center justify-between gap-2"
            >
              <div className="flex items-center gap-1.5 min-w-0">
                {fileVerified
                  ? <CheckCircle2 className="w-2.5 h-2.5 text-emerald-400 shrink-0" />
                  : <Circle className="w-2.5 h-2.5 text-muted-foreground/20 shrink-0" />}
                <span className={`text-[10px] font-mono truncate ${fileVerified ? "text-foreground/70" : "text-muted-foreground/35"}`}>{f.name}</span>
              </div>
              <span className="text-[9px] font-mono text-muted-foreground/30 shrink-0">{fmtSize(f.sizeKb * 1024)}</span>
            </motion.div>
          );
        })}
      </div>

      {/* Payload Availability */}
      {pkg.delivery && (
        <div className="pt-3 border-t border-white/5 space-y-2">
          <div className="text-[9px] font-mono font-bold text-muted-foreground/40 uppercase tracking-widest">Payload Availability</div>
          <div className="space-y-2">
             {pkg.delivery.targets.map(t => (
                <div key={`${t.platform}-${t.architecture}`} className="bg-black/20 p-2.5 rounded-lg border border-white/5 text-[10px] space-y-1.5">
                   <div className="flex justify-between font-mono text-cyan-300">
                     <span>{t.platform} / {t.architecture}</span>
                     <span className="text-muted-foreground/50">{t.format}</span>
                   </div>
                    {t.verification?.customerReady ? (
                      <div className="text-emerald-400/90 font-mono flex gap-1.5 items-start">
                        <ShieldCheck className="w-3 h-3 shrink-0 mt-0.5" />
                        <span className="leading-tight text-[9px]">
                          SIGNED CUSTOMER RELEASE — {t.verification.signatureClass} · key {t.verification.keyId}
                        </span>
                      </div>
                    ) : (
                      <div className="text-amber-400/80 font-mono flex gap-1.5 items-start">
                        <AlertTriangle className="w-3 h-3 shrink-0 mt-0.5" />
                        <span className="leading-tight text-[9px]">
                          {t.verification
                            ? (t.verification.status === "source-preview" ? "SOURCE PREVIEW — NOT INSTALLABLE" : "UNSIGNED DEVELOPER BUILD — NOT_CUSTOMER_READY")
                            : "UNSIGNED PAYLOAD"}
                          {" — "}{t.verification?.missingPrerequisites?.join("; ") || t.readinessLabel}
                        </span>
                      </div>
                    )}
                </div>
             ))}
          </div>
        </div>
      )}
{/* Patent badges */}
      <div className="flex flex-wrap gap-1 pt-1 border-t border-white/5">
        {pkg.patents.map(p => (
          <span key={p} className="text-[8px] font-mono px-1.5 py-0.5 rounded border"
            style={{ borderColor: `${pkg.color}25`, color: `${pkg.color}70` }}>
            {p}
          </span>
        ))}
      </div>
    </div>
  );
}

// ── Main Page ─────────────────────────────────────────────────────────────────

// ── BFS Contact Gate modal ────────────────────────────────────────────────────

interface ContactForm { name: string; org: string; email: string; role: string; useCase: string }

function ContactGate({
  onApproved,
  onClose,
}: {
  onApproved: (token: string, form: ContactForm) => void;
  onClose: () => void;
}) {
  const [form, setForm] = useState<ContactForm>({ name: "", org: "", email: "", role: "", useCase: "" });
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState("");

  const set = (k: keyof ContactForm) => (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement>) =>
    setForm(f => ({ ...f, [k]: e.target.value }));

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!form.name || !form.email || !form.org) { setError("Name, email, and organisation are required."); return; }
    setSubmitting(true); setError("");
    try {
      const res = await fetch(`${API_BASE}installer-pi/contact`, {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify(form),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) { setError(apiErrorMessage(data, "Contact request failed. Please try again.")); return; }
      if (typeof data.token !== "string" || !data.token) {
        setError("Contact request did not return a simulation access token. No simulation was started.");
        return;
      }
      onApproved(data.token, form);
    } catch { setError("Could not reach the contact API. Check your connection and try again."); }
    finally { setSubmitting(false); }
  };

  const fields: Array<{ key: keyof ContactForm; label: string; Icon: any; type?: string; placeholder: string; required?: boolean }> = [
    { key: "name",    label: "Full Name",        Icon: UserCheck,  placeholder: "Jane Smith",              required: true  },
    { key: "org",     label: "Organisation",     Icon: Building2,  placeholder: "Dept. of Energy / Acme",  required: true  },
    { key: "email",   label: "Work Email",       Icon: Mail,       type: "email", placeholder: "jane@doe.gov", required: true },
    { key: "role",    label: "Role / Title",     Icon: Briefcase,  placeholder: "Systems Engineer"                          },
    { key: "useCase", label: "Intended Use",     Icon: FileText,   placeholder: "Fleet provisioning for Site X"             },
  ];

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
      {/* backdrop */}
      <div className="absolute inset-0 bg-black/70 backdrop-blur-sm" onClick={onClose} />

      <motion.div
        initial={{ opacity: 0, scale: 0.96, y: 12 }}
        animate={{ opacity: 1, scale: 1, y: 0 }}
        exit={{ opacity: 0, scale: 0.96, y: 12 }}
        className="relative w-full max-w-md rounded-2xl border border-cyan-500/25 bg-[#050e1a] shadow-2xl overflow-hidden"
      >
        {/* header */}
        <div className="flex items-start justify-between p-6 pb-4 border-b border-border/20">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-cyan-500/10 border border-cyan-500/25 flex items-center justify-center">
              <Lock className="w-5 h-5 text-cyan-400" />
            </div>
            <div>
              <div className="font-bold text-base text-foreground">Simulation access request</div>
              <div className="text-[11px] font-mono text-muted-foreground/50 mt-0.5">InstallerPi demo · contact API required</div>
            </div>
          </div>
          <button onClick={onClose} className="text-muted-foreground/40 hover:text-muted-foreground transition-colors mt-0.5">
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* notice */}
        <div className="mx-6 mt-4 flex items-start gap-2.5 rounded-lg border border-amber-500/20 bg-amber-500/5 p-3">
          <AlertTriangle className="w-4 h-4 text-amber-400 shrink-0 mt-0.5" />
          <p className="text-[11px] font-mono text-muted-foreground/70 leading-relaxed">
            This request starts an illustrative installer simulation only. It does not download or verify
            installation media, sign a release, enroll a Pi, or change any device. Contact details are
            submitted to the contact API.
          </p>
        </div>

        {/* form */}
        <form onSubmit={submit} className="p-6 space-y-3.5">
          {fields.map(({ key, label, Icon, type, placeholder, required }) => (
            <div key={key}>
              <label className="block text-[10px] font-mono uppercase tracking-widest text-muted-foreground/50 mb-1.5">
                {label}{required && <span className="text-cyan-400 ml-0.5">*</span>}
              </label>
              <div className="relative">
                <Icon className="absolute left-3 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-muted-foreground/30" />
                <input
                  type={type ?? "text"}
                  value={form[key]}
                  onChange={set(key)}
                  placeholder={placeholder}
                  className="w-full rounded-lg border border-border/30 bg-black/30 pl-8 pr-3 py-2.5 text-sm text-foreground/80 placeholder:text-muted-foreground/25 focus:outline-none focus:border-cyan-500/40 transition-colors"
                />
              </div>
            </div>
          ))}

          {error && (
            <div role="alert" className="flex items-center gap-2 rounded-lg border border-red-500/20 bg-red-500/5 px-3 py-2.5">
              <AlertTriangle className="w-3.5 h-3.5 text-red-400 shrink-0" />
              <span className="text-xs font-mono text-red-400">{error}</span>
            </div>
          )}

          <div className="flex gap-3 pt-1">
            <button type="button" onClick={onClose}
              className="flex-1 py-2.5 rounded-xl border border-border/25 text-sm font-mono text-muted-foreground/50 hover:border-border/50 transition-all">
              Cancel
            </button>
            <button type="submit" disabled={submitting}
              className="flex-1 flex items-center justify-center gap-2 py-2.5 rounded-xl bg-cyan-500 text-black text-sm font-bold hover:bg-cyan-400 disabled:opacity-60 transition-all">
              {submitting ? <Loader2 className="w-4 h-4 animate-spin" /> : <Play className="w-4 h-4" />}
              {submitting ? "Submitting…" : "Start Simulation"}
            </button>
          </div>

          <div className="text-[9px] font-mono text-muted-foreground/25 text-center pt-1">
            Your information is logged to Guardian CRM and never shared with third parties.
          </div>
        </form>
      </motion.div>
    </div>
  );
}

// ── Main Page ─────────────────────────────────────────────────────────────────


// ── Gov Training Control Center ───────────────────────────────────────────────

function GovTrainingControlCenter() {
  const { getToken, isLoaded, isSignedIn } = useAuth();
  const [data, setData] = useState<{ candidates: GovernedTrainingCandidate[], terminology: string } | null>(null);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    if (!isLoaded || !isSignedIn) return;

    // Clerk does not expose getToken until authentication has loaded. A loaded,
    // signed-in state without it is an integration error, rather than a state
    // that should be silently treated as an anonymous user.
    if (typeof getToken !== "function") {
      setError("Authentication is unavailable. Please refresh and try again.");
      return;
    }

    let cancelled = false;

    const loadCandidates = async () => {
      setLoading(true);
      setError("");

      try {
        const token = await getToken();
        if (!token) throw new Error("Admin access required.");

        const res = await fetch(`${API_BASE}governed-training/candidates`, {
          headers: { Authorization: `Bearer ${token}` }
        });
        if (!res.ok) {
          if (res.status === 401 || res.status === 403) throw new Error("Admin access required.");
          throw new Error("Failed to load candidates");
        }

        const json = await res.json();
        if (!cancelled) {
          setData(json);
          setError("");
        }
      } catch (err) {
        if (!cancelled) {
          setError(err instanceof Error ? err.message : "Failed to load candidates");
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    };

    void loadCandidates();
    return () => { cancelled = true; };
  }, [isLoaded, isSignedIn, getToken]);

  if (!isLoaded || !isSignedIn) return null;

  return (
    <div className="rounded-xl border border-border/25 bg-card/10 p-6 space-y-4 mt-8">
      <div className="flex items-center justify-between">
         <h2 className="text-sm font-mono uppercase tracking-widest text-muted-foreground/40">Governed Training Control Center</h2>
      </div>

      {loading ? (
        <div className="flex items-center gap-2 text-muted-foreground/40 text-[10px] font-mono"><Loader2 className="w-3 h-3 animate-spin" /> Fetching queue...</div>
      ) : error ? (
        <div className="text-red-400/80 text-[11px] font-mono bg-red-500/10 border border-red-500/20 p-3 rounded">{error}</div>
      ) : data ? (
        <div className="space-y-4">
          <p className="text-[10px] font-mono text-muted-foreground/50 max-w-2xl leading-relaxed">{data.terminology}</p>
          {data.candidates.length === 0 ? (
            <div className="text-[10px] font-mono text-muted-foreground/30">No candidates in queue.</div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              {data.candidates.map(c => (
                <div key={c.candidateId} className="border border-white/5 bg-black/20 rounded-lg p-4 space-y-2 text-sm transition-colors hover:border-white/10">
                  <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-2">
                     <span className="font-mono text-[10px] text-cyan-400">{c.candidateId}</span>
                     <span className="text-[9px] font-mono uppercase tracking-widest px-2 py-1 rounded bg-white/5 border border-white/5 text-muted-foreground/70 shrink-0">{c.status}</span>
                  </div>
                  <div className="space-y-1">
                    {c.manifestSha256 && <div className="text-[9px] font-mono text-muted-foreground/40 truncate" title={c.manifestSha256}>Manifest: {c.manifestSha256}</div>}
                    {c.approvalReceiptSha256 && <div className="text-[9px] font-mono text-muted-foreground/40 truncate" title={c.approvalReceiptSha256}>Receipt: {c.approvalReceiptSha256}</div>}
                  </div>
                  <div className="text-[9px] font-mono text-amber-500/80 bg-amber-500/10 border border-amber-500/20 px-2.5 py-1.5 rounded inline-block mt-2">
                    {c.statement}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      ) : null}
    </div>
  );
}

export default function InstallerPiPage() {
  const clerkAvailable = useContext(GridClerkContext);
  return clerkAvailable
    ? <HostedInstallerPiPage />
    : <InstallerPiView isSignedIn={false} user={null} clerkAvailable={false} />;
}

function HostedInstallerPiPage() {
  const { isSignedIn, user } = useUser();
  return <InstallerPiView isSignedIn={!!isSignedIn} user={user} clerkAvailable />;
}

function InstallerPiView({ isSignedIn, user, clerkAvailable }: {
  isSignedIn: boolean;
  user: ReturnType<typeof useUser>["user"];
  clerkAvailable: boolean;
}) {
  const [session, setSession] = useState<SessionState | null>(null);
  const [launching, setLaunching] = useState(false);
  const [showGate, setShowGate] = useState(false);
  const [customNodes, setCustomNodes] = useState("");
  const [showNodeInput, setShowNodeInput] = useState(false);
  const [pageError, setPageError] = useState("");

  const termRef = useRef<HTMLDivElement>(null);
  const [packages, setPackages] = useState<PackageWithDelivery[]>(PACKAGES as unknown as PackageWithDelivery[]);

  useEffect(() => {
    fetch(`${API_BASE}installer-pi/packages`)
      .then(r => {
        if (!r.ok) throw new Error(`Package catalogue request failed (${r.status})`);
        return r.json();
      })
      .then(data => {
        if (!Array.isArray(data)) return;
        setPackages(PACKAGES.map((base) => {
          const remote = data.find((item: unknown): item is { id: string; delivery?: PackageDelivery } => (
            typeof item === "object"
            && item !== null
            && "id" in item
            && item.id === base.id
          ));
          return { ...base, delivery: remote?.delivery };
        }));
      })
      .catch(() => setPageError("Package catalogue unavailable. The cards below are illustrative, not verified delivery or Pi connectivity."));
  }, []);

  const pollRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const mounted = useRef(true);
  const activeSimulation = useRef<string | null>(null);
  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
      activeSimulation.current = null;
      if (pollRef.current) clearInterval(pollRef.current);
    };
  }, []);

  // Auto-scroll terminal
  useEffect(() => {
    if (termRef.current) {
      termRef.current.scrollTop = termRef.current.scrollHeight;
    }
  }, [session?.log.length]);

  // Poll while running
  const poll = useCallback(async (id: string) => {
    if (!mounted.current || activeSimulation.current !== id) return;
    try {
      const r = await fetch(`${API_BASE}installer-pi/sessions/${id}`);
      if (!r.ok) {
        const body = await r.json().catch(() => ({}));
        throw new Error(apiErrorMessage(body, `Simulation status request failed (${r.status}).`));
      }
      const data: unknown = await r.json();
      if (!mounted.current || activeSimulation.current !== id) return;
      if (!isInstallerSession(data) || data.sessionId !== id) {
        throw new Error("Invalid simulation status response. No Pi connectivity or installation is established.");
      }
      setSession(data);
      if (data.status !== "running") {
        if (pollRef.current) clearInterval(pollRef.current);
      }
    } catch (err) {
      if (!mounted.current || activeSimulation.current !== id) return;
      if (pollRef.current) clearInterval(pollRef.current);
      setPageError(err instanceof Error ? err.message : "Could not load simulation status.");
    }
  }, []);

  // Core launch — called after contact gate clears (token) or directly if signed in
  const launchWithToken = useCallback(async (contactToken?: string) => {
    setLaunching(true);
    setPageError("");
    try {
      const targetNodes = customNodes.trim()
        ? customNodes.split(",").map(s => s.trim()).filter(Boolean)
        : undefined;
      const res = await fetch(`${API_BASE}installer-pi/sessions`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ contactToken, targetNodes }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setPageError(apiErrorMessage(data, `Could not start the simulation (${res.status}).`));
        return;
      }
      const { sessionId } = data;
      if (typeof sessionId !== "string" || !sessionId) {
        setPageError("The simulation API returned no session ID. No simulation was started.");
        return;
      }
      if (!mounted.current) return;
      activeSimulation.current = sessionId;
      setSession({
        sessionId, status: "running", phase: "IDLE", phaseIndex: 0,
        nodes: targetNodes ?? ["GPOS-HUB-01","GPOS-FIELD-01","GPOS-FIELD-02","GPOS-CERTIFIER-01"],
        log: [], receipts: [], elapsedMs: 0,
      });
      pollRef.current = setInterval(() => poll(sessionId), 1500);
    } catch (err) {
      setPageError(err instanceof Error ? err.message : "Could not reach the simulation API.");
    } finally {
      setLaunching(false);
    }
  }, [customNodes, poll]);

  // Signed-in users submit contact information before starting the demo.
  // Anonymous users can submit the same request through the visible form.
  const handleLaunch = async () => {
    if (isSignedIn && user) {
      setLaunching(true);
      setPageError("");
      try {
        const email = user.primaryEmailAddress?.emailAddress ?? "signed-in@gp";
        const name  = user.fullName ?? user.username ?? email.split("@")[0];
        const res   = await fetch(`${API_BASE}installer-pi/contact`, {
          method: "POST", headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ name, org: "Guardian Posse (signed-in)", email, role: "Admin", useCase: "Admin launch — no gate" }),
        });
        const data = await res.json().catch(() => ({}));
        if (!res.ok) {
          setPageError(apiErrorMessage(data, `Contact request failed (${res.status}).`));
          return;
        }
        if (typeof data.token !== "string" || !data.token) {
          setPageError("Contact request did not return a simulation access token. No simulation was started.");
          return;
        }
        await launchWithToken(data.token);
        return;
      } catch (err) {
        setPageError(err instanceof Error ? err.message : "Could not reach the contact API.");
        return;
      } finally { setLaunching(false); }
    }
    setShowGate(true);
  };

  // Gate approval callback
  const handleGateApproved = (token: string) => {
    setShowGate(false);
    launchWithToken(token);
  };

  const reset = () => {
    activeSimulation.current = null;
    if (pollRef.current) clearInterval(pollRef.current);
    setSession(null);
    setPageError("");
  };

  const phase = session?.phase ?? "IDLE";
  const meta  = PHASE_META[phase];
  const running = session?.status === "running";
  const complete = session?.status === "complete";

  return (
    <div className="min-h-screen bg-[#020810] text-foreground">

      {/* ── BFS Contact Gate modal ─────────────────────────────────────────── */}
      <AnimatePresence>
        {showGate && (
          <ContactGate
            onApproved={handleGateApproved}
            onClose={() => setShowGate(false)}
          />
        )}
      </AnimatePresence>

      {/* ── Hero ───────────────────────────────────────────────────────────── */}
      <div className="relative overflow-hidden border-b border-border/25">
        {/* ambient glows */}
        <div className="absolute inset-0 pointer-events-none">
          <div className="absolute top-0 left-1/4 w-96 h-48 bg-cyan-500/6 blur-3xl" />
          <div className="absolute bottom-0 right-1/4 w-96 h-48 bg-violet-500/6 blur-3xl" />
        </div>

        <div className="container mx-auto px-6 max-w-7xl py-14">
          <div className="flex flex-col lg:flex-row items-center lg:items-start gap-12">

            {/* Left — copy */}
            <div className="flex-1 space-y-5">
              <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full border border-cyan-500/30 bg-cyan-500/5">
                <HardDrive className="w-3 h-3 text-cyan-400" />
                <span className="text-xs font-mono uppercase tracking-widest text-cyan-400">InstallerPi Simulation</span>
              </div>

              <h1 className="text-4xl lg:text-5xl font-bold leading-tight">
                InstallerPi<br />
                <span className="text-cyan-300">Simulation</span>
              </h1>

              <p className="text-muted-foreground text-base max-w-xl leading-relaxed">
                Explore an illustrative installer flow. This simulation uses no install media,
                does not produce or validate release signatures, and does not enroll or modify
                hardware. For an actual signed Pi enrollment, use the fleet wizard.
              </p>

              <div className="rounded-xl border border-amber-500/30 bg-amber-500/10 p-4 text-sm text-amber-100" role="note">
                <strong>Simulation only — not a production installer.</strong> Any phases, nodes,
                logs, or receipt-shaped output below are illustrative; no hardware is contacted
                or accepted, and no installation or signing occurs.
              </div>

              {/* Feature pills */}
              <div className="flex flex-wrap gap-2">
                {[
                  { icon: Lock,    label: "Encoding phase (illustrative)",  color: "#00E5FF" },
                  { icon: Hash,    label: "Verification phase (illustrative)", color: "#FBBF24" },
                  { icon: ShieldCheck, label: "Receipt phase (illustrative)", color: "#10B981" },
                  { icon: Zap,     label: "Secure-channel phase (illustrative)", color: "#A78BFA" },
                ].map(({ icon: Icon, label, color }) => (
                  <div key={label} className="flex items-center gap-1.5 px-3 py-1.5 rounded-full border border-border/25 bg-white/2 text-xs font-mono text-muted-foreground/60">
                    <Icon className="w-3 h-3 shrink-0" style={{ color }} />
                    {label}
                  </div>
                ))}
              </div>

              {/* Controls */}
              <div className="flex flex-wrap items-center gap-3 pt-2">
                {!session ? (
                  <>
                    <button
                      onClick={handleLaunch}
                      disabled={launching}
                      className="flex items-center gap-2 px-6 py-3 rounded-xl bg-cyan-500 text-black font-bold text-sm hover:bg-cyan-400 transition-all disabled:opacity-50"
                    >
                      {launching ? <Loader2 className="w-4 h-4 animate-spin" /> : <Play className="w-4 h-4" />}
                      {launching ? "Starting…" : "Run Simulation"}
                    </button>
                    <button
                      onClick={() => setShowNodeInput(v => !v)}
                      className="flex items-center gap-1.5 px-4 py-3 rounded-xl border border-border/30 text-sm font-mono text-muted-foreground/50 hover:border-cyan-500/30 hover:text-muted-foreground transition-all"
                    >
                      <Network className="w-3.5 h-3.5" />
                      Custom nodes
                    </button>
                  </>
                ) : (
                  <button
                    onClick={reset}
                    className="flex items-center gap-2 px-5 py-2.5 rounded-xl border border-border/30 text-sm font-mono text-muted-foreground/60 hover:border-cyan-500/30 transition-all"
                  >
                    <RotateCcw className="w-4 h-4" />
                    Reset Enclave
                  </button>
                )}
              </div>

              <Link href="/pi-fleet" className="inline-flex items-center gap-2 rounded-xl border border-cyan-500/40 bg-cyan-500/10 px-5 py-3 text-sm font-bold text-cyan-200 hover:bg-cyan-500/20 transition-all">
                Open Pi Fleet → Add a Pi (signed enrollment wizard)
              </Link>

              {pageError && (
                <div role="alert" className="max-w-xl rounded-xl border border-red-500/30 bg-red-500/10 px-4 py-3 text-sm text-red-300">
                  {pageError}
                </div>
              )}

              {/* Custom node input */}
              <AnimatePresence>
                {showNodeInput && !session && (
                  <motion.div initial={{ opacity:0, height:0 }} animate={{ opacity:1, height:"auto" }} exit={{ opacity:0, height:0 }}>
                    <input
                      value={customNodes}
                      onChange={e => setCustomNodes(e.target.value)}
                      placeholder="GPOS-HUB-01, GPOS-FIELD-01, GPOS-FIELD-02…"
                      className="w-full max-w-md rounded-lg border border-border/30 bg-card/40 px-3 py-2.5 text-xs font-mono text-foreground/80 placeholder:text-muted-foreground/30 focus:outline-none focus:border-cyan-500/40"
                    />
                    <div className="text-[9px] font-mono text-muted-foreground/30 mt-1">Comma-separated node IDs. Leave blank for the 4 default seed nodes.</div>
                  </motion.div>
                )}
              </AnimatePresence>
            </div>

            {/* Right — phase ring + status */}
            <div className="shrink-0 flex flex-col items-center gap-5">
              <PhaseRing phase={phase} />

              <div className="text-center space-y-1">
                <div className="text-lg font-bold" style={{ color: meta.color }}>{meta.label}</div>
                <div className="text-[11px] font-mono text-muted-foreground/50 max-w-[160px] text-center leading-relaxed">{meta.sub}</div>
              </div>

              {session && (
                <div className="flex gap-4 text-center">
                  <div>
                    <div className="text-[9px] font-mono text-muted-foreground/40 uppercase">Elapsed</div>
                    <div className="text-sm font-mono text-foreground/70">{fmtMs(session.elapsedMs)}</div>
                  </div>
                  <div>
                    <div className="text-[9px] font-mono text-muted-foreground/40 uppercase">Nodes</div>
                    <div className="text-sm font-mono text-foreground/70">{session.nodes.length}</div>
                  </div>
                  <div>
                    <div className="text-[9px] font-mono text-muted-foreground/40 uppercase">Receipts</div>
                    <div className="text-sm font-mono text-amber-300">{session.receipts.length}/3 simulated</div>
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>
      </div>

      {/* ── Phase breadcrumb strip ─────────────────────────────────────────── */}
      <div className="border-b border-border/20 bg-black/20">
        <div className="container mx-auto px-6 max-w-7xl">
          <div className="flex items-center gap-1 py-3 overflow-x-auto">
            {PHASES.filter(p => p !== "IDLE").map((p, i) => {
              const pi  = PHASES.indexOf(phase);
              const me  = PHASES.indexOf(p);
              const done   = me < pi;
              const active = me === pi;
              const color  = PHASE_META[p].color;
              return (
                <div key={p} className="flex items-center gap-1 shrink-0">
                  <div className={`text-[10px] font-mono px-2.5 py-1 rounded-full transition-all ${
                    active ? "font-bold" : ""
                  }`}
                    style={{
                      color: active ? color : done ? "#34D399" : "#374151",
                      background: active ? `${color}15` : done ? "rgba(52,211,153,0.06)" : "transparent",
                      border: `1px solid ${active ? color+"30" : done ? "rgba(52,211,153,0.2)" : "transparent"}`,
                    }}>
                    {p}
                  </div>
                  {i < PHASES.length - 2 && <ChevronRight className="w-3 h-3 text-muted-foreground/15 shrink-0" />}
                </div>
              );
            })}
          </div>
        </div>
      </div>

      {/* ── Main body ─────────────────────────────────────────────────────── */}
      <div className="container mx-auto px-6 max-w-7xl py-12">
        <div className="grid grid-cols-1 xl:grid-cols-3 gap-8">

          {/* ── Left column: packages ───────────────────────────────────── */}
          <div className="xl:col-span-2 space-y-6">
            <div className="flex items-center gap-2 mb-2">
              <Package className="w-4 h-4 text-muted-foreground/40" />
              <h2 className="text-sm font-mono uppercase tracking-widest text-muted-foreground/40">Illustrative Package Manifest</h2>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              {packages.map(pkg => (
                <PkgCard
                  key={pkg.id}
                  pkg={pkg}
                  phase={phase}
                  receipts={session?.receipts ?? []}
                />
              ))}
            </div>

            {/* Target fleet */}
            {session && (
              <div className="space-y-3 mt-8">
                <div className="flex items-center gap-2">
                  <Radio className="w-4 h-4 text-muted-foreground/40" />
                  <h2 className="text-sm font-mono uppercase tracking-widest text-muted-foreground/40">Simulated Target Nodes</h2>
                </div>
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                  {session.nodes.map(n => (
                    <NodeCard key={n} node={n} phase={phase} />
                  ))}
                </div>
              </div>
            )}

            {/* CRTA Receipt chain */}
            {session && session.receipts.length > 0 && (
              <div className="space-y-3 mt-8">
                <div className="flex items-center gap-2">
                  <ShieldCheck className="w-4 h-4 text-emerald-400/50" />
                  <h2 className="text-sm font-mono uppercase tracking-widest text-muted-foreground/40">Illustrative Receipt Output — Not Signed</h2>
                </div>
                <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                  {session.receipts.map((r, i) => (
                    <ReceiptCard key={r.packageId} r={r} idx={i} />
                  ))}
                </div>
              </div>
            )}

            {/* Idle placeholder */}
            {!session && (
              <div className="mt-8 rounded-2xl border border-dashed border-border/25 bg-black/10 p-16 text-center space-y-4">
                <HardDrive className="w-10 h-10 text-muted-foreground/15 mx-auto" />
                <div className="text-muted-foreground/30 text-sm font-mono">Simulation standing by. Run the demo to view illustrative phases.</div>
                <div className="text-muted-foreground/20 text-xs font-mono">
                  3 packages · 17 files · 54.7 MB · 4 nodes (default)
                </div>
              </div>
            )}
          </div>

          {/* ── Right column: terminal ─────────────────────────────────── */}
          <div className="space-y-4">
            <div className="flex items-center gap-2">
              <Terminal className="w-4 h-4 text-muted-foreground/40" />
              <h2 className="text-sm font-mono uppercase tracking-widest text-muted-foreground/40">Enclave Log</h2>
              {running && <Loader2 className="w-3 h-3 text-cyan-400 animate-spin ml-auto" />}
              {complete && <CheckCircle2 className="w-3 h-3 text-emerald-400 ml-auto" />}
            </div>

            {/* Terminal window */}
            <div className="rounded-xl border border-border/25 bg-black overflow-hidden">
              {/* Title bar */}
              <div className="flex items-center gap-1.5 px-4 py-2.5 border-b border-border/20 bg-black/50">
                <div className="w-2.5 h-2.5 rounded-full bg-red-500/60" />
                <div className="w-2.5 h-2.5 rounded-full bg-yellow-500/60" />
                <div className="w-2.5 h-2.5 rounded-full bg-green-500/60" />
                <span className="ml-3 text-[10px] font-mono text-muted-foreground/30">installer-pi — simulation output (not a device log)</span>
              </div>

              {/* Log output */}
              <div ref={termRef}
                className="h-[480px] overflow-y-auto p-4 space-y-1 font-mono text-[11px] leading-relaxed"
                style={{ scrollbarWidth: "thin", scrollbarColor: "#1f2937 transparent" }}
              >
                {!session && (
                  <div className="text-muted-foreground/20">
                    <span className="text-cyan-500/40">simulation@demo:~$</span> _
                  </div>
                )}
                {session?.log.map((line, i) => (
                  <motion.div key={i}
                    initial={{ opacity: 0 }} animate={{ opacity: 1 }}
                    transition={{ duration: 0.15 }}
                    className="flex gap-2"
                  >
                    <span className="text-muted-foreground/20 shrink-0 text-[9px] mt-0.5">
                      {new Date(line.ts).toLocaleTimeString("en-US", { hour12: false, hour: "2-digit", minute: "2-digit", second: "2-digit" })}
                    </span>
                    <span style={{ color: LOG_COLORS[line.level] ?? "#94A3B8" }}>{line.msg}</span>
                  </motion.div>
                ))}
                {running && (
                  <div className="flex gap-2 animate-pulse">
                    <span className="text-muted-foreground/20 text-[9px]">…</span>
                    <span className="text-muted-foreground/40">▌</span>
                  </div>
                )}
              </div>
            </div>

            {/* Phase timeline sidebar */}
            <div className="rounded-xl border border-border/20 bg-card/20 p-4 space-y-2">
              <div className="text-[10px] font-mono uppercase tracking-widest text-muted-foreground/30 mb-3">Phase Timeline</div>
              {PHASES.filter(p => p !== "IDLE").map(p => {
                const pi = PHASES.indexOf(phase);
                const me = PHASES.indexOf(p);
                const done   = me < pi;
                const active = me === pi;
                const m = PHASE_META[p];
                return (
                  <div key={p} className="flex items-center gap-2.5">
                    <div className="w-5 h-5 rounded-full flex items-center justify-center shrink-0"
                      style={{
                        background: active ? `${m.color}20` : done ? "rgba(52,211,153,0.10)" : "rgba(255,255,255,0.03)",
                        border: `1px solid ${active ? m.color+"50" : done ? "rgba(52,211,153,0.3)" : "rgba(255,255,255,0.06)"}`,
                      }}>
                      {done
                        ? <CheckCircle2 className="w-2.5 h-2.5 text-emerald-400" />
                        : active
                        ? <Loader2 className="w-2.5 h-2.5 animate-spin" style={{ color: m.color }} />
                        : <Circle className="w-2.5 h-2.5 text-muted-foreground/10" />}
                    </div>
                    <div>
                      <div className="text-[10px] font-mono font-bold"
                        style={{ color: active ? m.color : done ? "#34D399" : "#374151" }}>{m.label}</div>
                      {active && <div className="text-[9px] text-muted-foreground/40">{m.sub}</div>}
                    </div>
                  </div>
                );
              })}
            </div>

            {/* Illustrative demo reference card */}
            <div className="rounded-xl border border-border/20 bg-card/10 p-4 space-y-2">
              <div className="text-[10px] font-mono uppercase tracking-widest text-muted-foreground/30 mb-2">Illustrative Reference Values — Not Verified</div>
              {[
                { l: "Target Pi",      v: "Raspberry Pi 5 (4 GB)"  },
                { l: "Nucleus ports",  v: "7340 (enc) · 7341 (dec)" },
                { l: "Codec ratio",    v: "≈ 28× compression"        },
                { l: "Channel",        v: "ML-KEM-768 (NIST FIPS)"  },
                { l: "Signature",      v: "ML-DSA-65 + CRTA chain"  },
                { l: "Total payload",  v: "54.7 MB → 1.95 MB"       },
                { l: "Patents",        v: "GP-NP-61/62/88/95/98/105" },
              ].map(r => (
                <div key={r.l} className="flex justify-between gap-2">
                  <span className="text-[10px] font-mono text-muted-foreground/30">{r.l}</span>
                  <span className="text-[10px] font-mono text-foreground/50 text-right">{r.v}</span>
                </div>
              ))}
            </div>
          </div>
        </div>

        {/* Gov Training Control Center */}
        <div className="mt-8">
          {clerkAvailable ? <GovTrainingControlCenter /> : (
            <section role="status" className="rounded-xl border border-amber-500/30 p-4 text-sm text-amber-200">
              Local/public view — no hosted Clerk session is assumed. Hosted training controls
              are unavailable here. Use the operator-protected Hub destinations above for real
              Pi enrollment and fleet operations; this installer remains a simulation.
            </section>
          )}
        </div>
      </div>
      <PiOperationsBridge current="installer-pi" />
    </div>
  );
}
