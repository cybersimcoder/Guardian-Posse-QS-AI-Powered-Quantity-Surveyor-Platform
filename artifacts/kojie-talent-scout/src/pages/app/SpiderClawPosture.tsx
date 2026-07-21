import { useState } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { useQuery, useMutation } from "@tanstack/react-query";
import { AppLayout } from "@/components/layout/AppLayout";
import {
  Shield, ShieldCheck, ShieldAlert, ShieldX,
  Upload, Download, RefreshCw, ChevronDown, ChevronUp,
  CheckCircle2, AlertTriangle, XCircle, Loader2, Server, Lock, Eye,
} from "lucide-react";
import {
  getSpiderclawPosture, pushSpiderclawPosture,
  type SpiderclawPostureReport, type SpiderclawPractice,
} from "@/lib/api";

// ── Score ring ───────────────────────────────────────────────────────────────

function ScoreRing({ score, size = 88 }: { score: number; size?: number }) {
  const r    = (size / 2) - 8;
  const circ = 2 * Math.PI * r;
  const color =
    score >= 80 ? "#34d399" :
    score >= 60 ? "#60a5fa" :
    score >= 40 ? "#fbbf24" : "#f87171";
  return (
    <svg viewBox={`0 0 ${size} ${size}`} width={size} height={size} className="-rotate-90">
      <circle cx={size/2} cy={size/2} r={r} fill="none" stroke="currentColor" strokeWidth="7"
        className="text-border" />
      <circle cx={size/2} cy={size/2} r={r} fill="none" stroke={color} strokeWidth="7"
        strokeDasharray={`${(score / 100) * circ} ${circ}`} strokeLinecap="round"
        className="transition-all duration-700" />
      <text x={size/2} y={size/2} textAnchor="middle" dominantBaseline="middle"
        style={{ fontSize: size * 0.22, fontWeight: 700, fill: color,
          transform: "rotate(90deg)", transformOrigin: `${size/2}px ${size/2}px` }}>
        {score}
      </text>
    </svg>
  );
}

// ── Status badge ─────────────────────────────────────────────────────────────

function StatusBadge({ status }: { status: "pass" | "partial" | "fail" }) {
  if (status === "pass")    return <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />;
  if (status === "partial") return <AlertTriangle className="w-4 h-4 text-amber-400 shrink-0" />;
  return <XCircle className="w-4 h-4 text-red-400 shrink-0" />;
}

function StatusPill({ status }: { status: "pass" | "partial" | "fail" }) {
  const cls =
    status === "pass"    ? "text-emerald-400 border-emerald-500/30 bg-emerald-500/10" :
    status === "partial" ? "text-amber-400 border-amber-500/30 bg-amber-500/10" :
                           "text-red-400 border-red-500/30 bg-red-500/10";
  return (
    <span className={`px-2 py-0.5 rounded-full border text-[10px] font-mono uppercase ${cls}`}>
      {status}
    </span>
  );
}

// ── Bar ──────────────────────────────────────────────────────────────────────

function ScoreBar({ score }: { score: number }) {
  const color =
    score >= 80 ? "bg-emerald-400" :
    score >= 60 ? "bg-sky-400" :
    score >= 40 ? "bg-amber-400" : "bg-red-400";
  return (
    <div className="w-full h-1.5 bg-border rounded-full overflow-hidden">
      <motion.div
        className={`h-full rounded-full ${color}`}
        initial={{ width: 0 }} animate={{ width: `${score}%` }}
        transition={{ duration: 0.6, ease: "easeOut" }}
      />
    </div>
  );
}

// ── Practice family accordion ─────────────────────────────────────────────────

const FAMILY_LABELS: Record<string, string> = {
  AC: "Access Control",
  AU: "Audit & Accountability",
  CM: "Configuration Management",
  IA: "Identification & Authentication",
  SC: "System & Comms Protection",
  SI: "System & Info Integrity",
};

function FamilyAccordion({
  family, score, passing, total, practices,
}: {
  family: string; score: number; passing: number; total: number; practices: SpiderclawPractice[];
}) {
  const [open, setOpen] = useState(false);
  return (
    <div className="rounded-lg border border-border overflow-hidden">
      <button
        onClick={() => setOpen(o => !o)}
        className="w-full flex items-center gap-3 px-4 py-3 hover:bg-muted/40 transition-colors text-left"
      >
        <span className="text-[10px] font-mono text-primary border border-primary/30 bg-primary/10 px-2 py-0.5 rounded shrink-0">
          {family}
        </span>
        <span className="flex-1 text-sm font-medium">{FAMILY_LABELS[family] ?? family}</span>
        <div className="flex items-center gap-3 shrink-0">
          <span className="text-xs text-muted-foreground font-mono">
            {passing}/{total} pass
          </span>
          <div className="w-24"><ScoreBar score={score} /></div>
          <span className="text-xs font-mono font-semibold w-8 text-right">{score}</span>
          {open ? <ChevronUp className="w-4 h-4 text-muted-foreground" /> : <ChevronDown className="w-4 h-4 text-muted-foreground" />}
        </div>
      </button>
      <AnimatePresence>
        {open && (
          <motion.div initial={{ height: 0, opacity: 0 }} animate={{ height: "auto", opacity: 1 }}
            exit={{ height: 0, opacity: 0 }} className="overflow-hidden border-t border-border">
            <div className="p-3 space-y-2">
              {practices.map((p) => (
                <div key={p.id} className="flex items-start gap-3 px-2 py-2 rounded-md hover:bg-muted/30 transition-colors">
                  <StatusBadge status={p.status} />
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="text-xs font-mono text-muted-foreground">{p.id}</span>
                      <span className="text-xs font-medium">{p.name}</span>
                      <StatusPill status={p.status} />
                    </div>
                    <p className="text-[11px] text-muted-foreground mt-0.5 leading-relaxed">{p.evidence}</p>
                  </div>
                  <span className="text-xs font-mono shrink-0 pt-0.5">{p.score}</span>
                </div>
              ))}
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}

// ── Main page ─────────────────────────────────────────────────────────────────

export default function SpiderClawPosture() {
  const [pushResult, setPushResult] = useState<{ ok: boolean; message: string } | null>(null);

  const { data, isLoading, isError, refetch, isFetching } = useQuery<SpiderclawPostureReport>({
    queryKey: ["spiderclaw-posture"],
    queryFn: getSpiderclawPosture,
    staleTime: 30_000,
  });

  const pushMut = useMutation({
    mutationFn: pushSpiderclawPosture,
    onSuccess: (r) => setPushResult(r),
    onError: (e: Error) => setPushResult({ ok: false, message: e.message }),
  });

  function exportForOtcomply() {
    if (!data) return;
    const payload = {
      type: "spiderclaw-posture-export",
      destination: "otcomply.com",
      node: data.node,
      overall: data.overall,
      cmmc_families: data.cmmc_families.map((f: any) => ({
        family: f.family, score: f.score, passing: f.passing, total: f.total,
      })),
      nist_csf: data.nist_csf,
      soc_ii: data.soc_ii,
      flags: data.flags,
      ts: data.ts,
    };
    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: "application/json" });
    const url  = URL.createObjectURL(blob);
    const a    = document.createElement("a");
    a.href = url; a.download = `spiderclaw-posture-${data.node.hostname}-${Date.now()}.json`;
    a.click(); URL.revokeObjectURL(url);
  }

  const d = data;
  const comp = d?.overall.composite ?? 0;
  const compColor =
    comp >= 80 ? "text-emerald-400" :
    comp >= 60 ? "text-sky-400" :
    comp >= 40 ? "text-amber-400" : "text-red-400";

  return (
    <AppLayout>
      {/* Header */}
      <div className="flex items-center justify-between mb-6">
        <div className="flex items-center gap-3">
          <div className="w-8 h-8 rounded-lg bg-sky-500/15 border border-sky-500/30 flex items-center justify-center shrink-0">
            <Shield className="w-4 h-4 text-sky-400" />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <h1 className="text-2xl font-display font-bold">Cybersecurity Posture</h1>
              <span className="text-[10px] font-mono uppercase tracking-widest px-2 py-0.5 rounded border border-sky-500/30 text-sky-400 bg-sky-500/10">SpiderClaw™</span>
            </div>
            <p className="text-sm text-muted-foreground">CMMC L2 · NIST CSF 2.0 · SOC II — live node assessment</p>
          </div>
        </div>
        <button
          onClick={() => refetch()}
          disabled={isFetching}
          className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-border text-xs text-muted-foreground hover:text-foreground hover:bg-muted transition-colors disabled:opacity-40"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${isFetching ? "animate-spin" : ""}`} />
          Refresh
        </button>
      </div>

      {isLoading && (
        <div className="flex flex-col items-center gap-4 py-20">
          <Loader2 className="w-8 h-8 text-sky-400 animate-spin" />
          <p className="text-sm text-muted-foreground">Running posture assessment…</p>
        </div>
      )}

      {isError && (
        <div className="glass-panel rounded-xl border border-destructive/30 bg-destructive/5 p-6 flex items-center gap-3">
          <ShieldAlert className="w-5 h-5 text-destructive shrink-0" />
          <p className="text-sm">Could not reach SpiderClaw field API — check the server is running and try again.</p>
        </div>
      )}

      {d && (
        <div className="space-y-5">

          {/* Composite score card */}
          <div className="glass-panel rounded-xl border border-border p-5">
            <div className="flex items-center gap-6">
              <ScoreRing score={comp} size={96} />
              <div className="flex-1">
                <div className="flex items-center gap-2 mb-1">
                  <span className={`text-3xl font-display font-black ${compColor}`}>{comp}</span>
                  <span className="text-sm text-muted-foreground">/ 100 composite</span>
                </div>
                <div className="text-xs text-muted-foreground mb-3">
                  Node: <span className="font-mono text-foreground">{d.node.hostname}</span>
                  {" · "}{d.node.arch} · {d.node.platform}
                  {" · "}<span className="font-mono">{new Date(d.ts).toLocaleTimeString()}</span>
                </div>
                {/* 3 sub-scores */}
                <div className="grid grid-cols-3 gap-3">
                  {[
                    { label: "CMMC L2", score: d.overall.cmmc_l2, icon: ShieldCheck },
                    { label: "NIST CSF", score: d.overall.nist_csf, icon: Eye },
                    { label: "SOC II", score: d.overall.soc_ii, icon: Lock },
                  ].map(({ label, score, icon: Icon }) => (
                    <div key={label} className="rounded-lg border border-border p-3 text-center">
                      <Icon className="w-4 h-4 mx-auto mb-1 text-muted-foreground" />
                      <div className="text-xl font-bold font-display">{score}</div>
                      <div className="text-[10px] font-mono text-muted-foreground uppercase">{label}</div>
                      <div className="mt-2"><ScoreBar score={score} /></div>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          </div>

          {/* Flag strip */}
          <div className="flex flex-wrap gap-2">
            {[
              { label: "Key Provisioned", on: d.flags.key_provisioned, icon: Lock },
              { label: "Genesis Bundle",  on: d.flags.genesis_exists,  icon: ShieldCheck },
              { label: "Site Lace",       on: d.flags.lace_exists,     icon: Server },
              { label: "Anchor Web",      on: d.flags.anchor_exists,   icon: Shield },
              { label: "Egress Guard",    on: d.flags.enclave_offline,  icon: ShieldX },
              { label: "Local AI",        on: d.flags.local_ai,         icon: Server },
            ].map(({ label, on, icon: Icon }) => (
              <div key={label}
                className={`flex items-center gap-1.5 px-2.5 py-1 rounded-full border text-[11px] font-mono
                  ${on ? "border-emerald-500/30 bg-emerald-500/10 text-emerald-300" : "border-border text-muted-foreground"}`}>
                <Icon className="w-3 h-3" /> {label}
              </div>
            ))}
          </div>

          {/* NIST CSF + SOC II side by side */}
          <div className="grid sm:grid-cols-2 gap-4">
            <div className="glass-panel rounded-xl border border-border p-4">
              <h3 className="text-[10px] font-mono uppercase tracking-widest text-muted-foreground mb-3">NIST CSF 2.0</h3>
              <div className="space-y-2.5">
                {d.nist_csf.map((f: { fn: string; score: number }) => (
                  <div key={f.fn} className="flex items-center gap-2">
                    <span className="text-xs w-20 font-medium">{f.fn}</span>
                    <div className="flex-1"><ScoreBar score={f.score} /></div>
                    <span className="text-xs font-mono w-8 text-right">{f.score}</span>
                  </div>
                ))}
              </div>
            </div>
            <div className="glass-panel rounded-xl border border-border p-4">
              <h3 className="text-[10px] font-mono uppercase tracking-widest text-muted-foreground mb-3">SOC II Trust Service Criteria</h3>
              <div className="space-y-2.5">
                {d.soc_ii.map((c: { criterion: string; score: number }) => (
                  <div key={c.criterion} className="flex items-center gap-2">
                    <span className="text-xs w-28 font-medium truncate">{c.criterion}</span>
                    <div className="flex-1"><ScoreBar score={c.score} /></div>
                    <span className="text-xs font-mono w-8 text-right">{c.score}</span>
                  </div>
                ))}
              </div>
            </div>
          </div>

          {/* CMMC L2 practice families */}
          <div>
            <h3 className="text-[10px] font-mono uppercase tracking-widest text-muted-foreground mb-2">
              CMMC L2 — {d.practices.filter((p: SpiderclawPractice) => p.status === "pass").length} / {d.practices.length} practices passing
            </h3>
            <div className="space-y-2">
              {d.cmmc_families.map((f: any) => (
                <FamilyAccordion key={f.family}
                  family={f.family} score={f.score} passing={f.passing} total={f.total}
                  practices={f.practices}
                />
              ))}
            </div>
          </div>

          {/* Action buttons */}
          <div className="glass-panel rounded-xl border border-border p-4 space-y-3">
            <h3 className="text-[10px] font-mono uppercase tracking-widest text-muted-foreground">
              Distribute Posture Bundle
            </h3>
            <div className="flex flex-wrap gap-3">
              <button
                onClick={() => { setPushResult(null); pushMut.mutate(); }}
                disabled={pushMut.isPending}
                className="flex items-center gap-2 px-4 py-2 rounded-lg bg-primary text-primary-foreground text-sm font-medium
                  hover:bg-primary/90 disabled:opacity-40 transition-colors"
              >
                {pushMut.isPending ? <Loader2 className="w-4 h-4 animate-spin" /> : <Upload className="w-4 h-4" />}
                Push to gpcybersecurity.com
              </button>
              <button
                onClick={exportForOtcomply}
                className="flex items-center gap-2 px-4 py-2 rounded-lg border border-border text-sm font-medium
                  hover:bg-muted transition-colors"
              >
                <Download className="w-4 h-4" />
                Export for otcomply.com
              </button>
            </div>
            <AnimatePresence>
              {pushResult && (
                <motion.div initial={{ opacity: 0, y: -4 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }}
                  className={`flex items-start gap-2 rounded-lg px-3 py-2 text-xs border
                    ${pushResult.ok
                      ? "border-emerald-500/30 bg-emerald-500/5 text-emerald-300"
                      : "border-amber-500/30 bg-amber-500/5 text-amber-300"}`}>
                  {pushResult.ok
                    ? <ShieldCheck className="w-4 h-4 shrink-0 mt-0.5" />
                    : <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />}
                  {pushResult.message}
                </motion.div>
              )}
            </AnimatePresence>
            <p className="text-[10px] text-muted-foreground/70 leading-relaxed">
              "Push" ships a posture bundle to the gpcybersecurity.com relay — requires GP_RELAY_ID to be set on this node.
              "Export" downloads a JSON file formatted for OT Comply document intake.
            </p>
          </div>

        </div>
      )}
    </AppLayout>
  );
}
