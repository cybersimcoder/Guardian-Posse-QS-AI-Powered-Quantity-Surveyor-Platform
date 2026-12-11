// ZeroClawCompliance.tsx — SpiderClaw Live Compliance Hub (ZeroClaw backend)
// Wires: GET /api/zeroclaw/compliance · GET /api/zeroclaw/platforms
//        POST /api/zeroclaw/platforms/enroll · GET /api/zeroclaw/train/status
//        GET /api/zeroclaw/train/platform-scores
// FAM-ZC · GP-#769–#884 cross-chain compliance sovereignty

import { useState } from "react";
import { Link } from "wouter";
import { motion, AnimatePresence } from "framer-motion";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import {
  ShieldCheck, AlertTriangle, RefreshCw, Check, Copy, Plus,
  Activity, Zap, Lock, Globe, ChevronDown, ChevronUp,
  BookOpen, Server, TrendingUp, Clock,
} from "lucide-react";
import { cn } from "@/lib/utils";
import { API_BASE } from "@/lib/api";
import { useActivityIdentity } from "@/lib/activityIdentity";

// ── Types ─────────────────────────────────────────────────────────────────────

interface Chain { acronym: string; name: string; gp: string; desc: string; color: string; status: string; tag: string }
interface ComplianceData { ok: boolean; relay: { online: boolean; relayId: string | null; registered: boolean }; chains: Chain[]; chainHead: string; ts: string }

interface Vertical { id: string; label: string; score: number; required: { key: string; label: string }[]; covered: { key: string; label: string }[]; missing: { key: string; label: string }[]; docCount: number }
interface TrainStatus { ok: boolean; verticals: Vertical[]; totalScore: number; chainHead: string; categories: { key: string; label: string }[]; history: TrainingDoc[]; ts: string }

interface TrainingDoc { id: string; docTitle: string; category: string; verticals: string[]; isCui: boolean; piiLevel: string; charCount: number; submittedAt: string; receiptId: string }
interface Platform { id: string; name: string; slug: string; status: string; enrolledAt: string; lastSeen: string | null; eventCount: number; chainHead: string }
interface PlatformScore { id: string; label: string; href: string; score: number; verticals: { id: string; label: string; score: number; missing: { key: string; label: string }[] }[]; missing: { key: string; label: string; vertical: string }[] }

// ── API helpers ───────────────────────────────────────────────────────────────

const api = {
  compliance:      () => fetch(`${API_BASE}zeroclaw/compliance`).then(r => r.json()) as Promise<ComplianceData>,
  trainStatus:     () => fetch(`${API_BASE}zeroclaw/train/status`).then(r => r.json()) as Promise<TrainStatus>,
  platformScores:  () => fetch(`${API_BASE}zeroclaw/train/platform-scores`).then(r => r.json()) as Promise<{ ok: boolean; platforms: PlatformScore[] }>,
  platforms:       () => fetch(`${API_BASE}zeroclaw/platforms`).then(r => r.json()) as Promise<{ ok: boolean; platforms: Platform[] }>,
  enroll: async (platformId: string, platformName: string, token: string) => {
    const res = await fetch(`${API_BASE}zeroclaw/platforms/enroll`, {
      method: "POST", credentials: "omit", cache: "no-store",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
      body: JSON.stringify({ platformId, platformName }),
    });
    const body = await res.json().catch(() => ({})) as {
      ok?: boolean; error?: string; message?: string;
      platformId?: string; name?: string; token?: string; enrolledAt?: string; chainHead?: string;
      sdkExample?: { curl: string; fetch: string };
    };
    return { status: res.status, ...body };
  },
  submitDoc: async (body: { docTitle: string; category: string; verticals: string[]; isCui: boolean; piiLevel: string; docBody?: string }, token: string) => {
    const res = await fetch(`${API_BASE}zeroclaw/train`, {
      method: "POST", credentials: "omit", cache: "no-store",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
      body: JSON.stringify(body),
    });
    const data = await res.json().catch(() => ({})) as {
      ok?: boolean; error?: string; message?: string; receiptId?: string;
      scoreDelta?: { vertical: string; label: string; before: number; after: number }[];
    };
    return { status: res.status, ...data };
  },
};

// ── Utilities ─────────────────────────────────────────────────────────────────

function ScoreRing({ score, size = 48 }: { score: number; size?: number }) {
  const r = (size - 6) / 2;
  const circ = 2 * Math.PI * r;
  const color = score >= 80 ? "#10B981" : score >= 50 ? "#F59E0B" : "#EF4444";
  return (
    <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`}>
      <circle cx={size/2} cy={size/2} r={r} fill="none" stroke="#ffffff10" strokeWidth={5} />
      <circle cx={size/2} cy={size/2} r={r} fill="none" stroke={color} strokeWidth={5}
        strokeDasharray={`${(score / 100) * circ} ${circ}`}
        strokeLinecap="round" transform={`rotate(-90 ${size/2} ${size/2})`} />
      <text x={size/2} y={size/2 + 4} textAnchor="middle" fontSize={11} fontWeight="bold" fill={color} fontFamily="monospace">{score}%</text>
    </svg>
  );
}

function CopyButton({ text }: { text: string }) {
  const [c, setC] = useState(false);
  return (
    <button onClick={() => { navigator.clipboard.writeText(text); setC(true); setTimeout(() => setC(false), 2000); }}
      className="flex items-center gap-1 rounded px-1.5 py-0.5 font-mono text-[9px] text-muted-foreground hover:bg-muted/40 transition-colors">
      {c ? <Check className="h-3 w-3 text-emerald-400" /> : <Copy className="h-3 w-3" />}
    </button>
  );
}

function timeAgo(ts: string | null): string {
  if (!ts) return "Never";
  const s = Math.floor((Date.now() - new Date(ts).getTime()) / 1000);
  if (s < 60) return `${s}s ago`;
  const m = Math.floor(s / 60);
  if (m < 60) return `${m}m ago`;
  return `${Math.floor(m / 60)}h ago`;
}

// ── Chain card ────────────────────────────────────────────────────────────────

function ChainCard({ chain }: { chain: Chain }) {
  return (
    <div className="flex flex-col gap-2 rounded-xl border border-border/30 bg-card/30 p-4">
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <div className="h-2 w-2 rounded-full" style={{
            backgroundColor: chain.status === "active" ? "#10B981" : "#94A3B8",
            boxShadow: chain.status === "active" ? "0 0 6px #10B98180" : "none",
          }} />
          <span className="font-mono text-[11px] font-bold text-foreground">{chain.acronym}</span>
        </div>
        <span className={cn(
          "rounded-full border px-2 py-0 font-mono text-[9px] font-bold uppercase",
          chain.status === "active" ? "border-emerald-500/30 bg-emerald-500/10 text-emerald-400" : "border-border/30 bg-muted/20 text-muted-foreground"
        )}>{chain.status}</span>
      </div>
      <div className="font-mono text-[10px] font-bold text-foreground/80">{chain.name}</div>
      <p className="text-[10px] text-muted-foreground leading-relaxed">{chain.desc}</p>
      <div className="flex items-center justify-between gap-2 border-t border-border/20 pt-2">
        <code className="font-mono text-[9px] text-cyan-400">{chain.gp}</code>
        <code className="font-mono text-[9px] text-muted-foreground/60">{chain.tag}</code>
      </div>
    </div>
  );
}

// ── Vertical score card ───────────────────────────────────────────────────────

function VerticalCard({ v }: { v: Vertical }) {
  const [expanded, setExpanded] = useState(false);
  return (
    <div className="rounded-xl border border-border/30 bg-card/20 p-4">
      <div className="flex items-center gap-3">
        <ScoreRing score={v.score} />
        <div className="flex-1 min-w-0">
          <div className="flex items-center justify-between">
            <span className="font-mono text-[11px] font-bold text-foreground">{v.label}</span>
            <button onClick={() => setExpanded(e => !e)} className="flex h-6 w-6 items-center justify-center rounded border border-border/30 hover:bg-muted/30 transition-colors">
              {expanded ? <ChevronUp className="h-3 w-3" /> : <ChevronDown className="h-3 w-3" />}
            </button>
          </div>
          <div className="mt-1 h-1.5 w-full overflow-hidden rounded-full bg-muted/40">
            <div className="h-full rounded-full transition-all" style={{
              width: `${v.score}%`,
              backgroundColor: v.score >= 80 ? "#10B981" : v.score >= 50 ? "#F59E0B" : "#EF4444",
            }} />
          </div>
          <div className="mt-1 flex items-center gap-3 font-mono text-[9px] text-muted-foreground">
            <span>{v.covered.length}/{v.required.length} categories</span>
            <span>{v.docCount} docs</span>
            {v.missing.length > 0 && <span className="text-amber-400">{v.missing.length} gaps</span>}
          </div>
        </div>
      </div>
      <AnimatePresence>
        {expanded && (
          <motion.div initial={{ opacity: 0, height: 0 }} animate={{ opacity: 1, height: "auto" }} exit={{ opacity: 0, height: 0 }}>
            <div className="mt-3 flex flex-col gap-2 border-t border-border/20 pt-3">
              {v.missing.length > 0 && (
                <div>
                  <div className="font-mono text-[9px] uppercase tracking-wider text-amber-400 mb-1">Missing coverage</div>
                  <div className="flex flex-wrap gap-1">
                    {v.missing.map(m => <span key={m.key} className="rounded bg-amber-500/10 border border-amber-500/20 px-1.5 py-0 font-mono text-[9px] text-amber-400">{m.label}</span>)}
                  </div>
                </div>
              )}
              {v.covered.length > 0 && (
                <div>
                  <div className="font-mono text-[9px] uppercase tracking-wider text-emerald-400 mb-1">Covered</div>
                  <div className="flex flex-wrap gap-1">
                    {v.covered.map(c => <span key={c.key} className="rounded bg-emerald-500/10 border border-emerald-500/20 px-1.5 py-0 font-mono text-[9px] text-emerald-400">{c.label}</span>)}
                  </div>
                </div>
              )}
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}

// ── Platform row ──────────────────────────────────────────────────────────────

function PlatformRow({ p }: { p: Platform }) {
  return (
    <div className="flex items-center gap-3 rounded-lg border border-border/20 bg-muted/10 px-3 py-2.5">
      <div className={cn("h-2 w-2 shrink-0 rounded-full",
        p.status === "active" ? "bg-emerald-400" : p.status === "enrolled" ? "bg-amber-400" : "bg-muted-foreground/40")} />
      <div className="flex-1 min-w-0">
        <div className="flex items-center gap-2">
          <span className="font-mono text-[11px] font-bold text-foreground">{p.name}</span>
          <code className="font-mono text-[9px] text-muted-foreground">{p.id}</code>
          <span className={cn("rounded-full border px-1.5 py-0 font-mono text-[9px]",
            p.status === "active" ? "border-emerald-500/30 bg-emerald-500/10 text-emerald-400" : "border-border/30 bg-muted/20 text-muted-foreground"
          )}>{p.status}</span>
        </div>
      </div>
      <div className="flex items-center gap-4 font-mono text-[10px] text-muted-foreground">
        <span>{p.eventCount} events</span>
        <span>{timeAgo(p.lastSeen)}</span>
        <code className="text-cyan-400 hidden sm:block">{p.chainHead}</code>
      </div>
    </div>
  );
}

// ── Enroll form ───────────────────────────────────────────────────────────────

function EnrollForm({ categories }: { categories: { key: string; label: string }[]; onSuccess?: () => void }) {
  const qc = useQueryClient();
  const identity = useActivityIdentity();
  const isSignedOut = !identity.loading && identity.key.endsWith(":signed-out");
  const [platformId, setPlatformId] = useState("");
  const [platformName, setPlatformName] = useState("");
  const [authError, setAuthError] = useState<string | null>(null);
  const [result, setResult] = useState<Awaited<ReturnType<typeof api.enroll>> | null>(null);

  const enroll = useMutation({
    onError: () => setAuthError("Could not reach the server. Enrollment was not confirmed."),
    mutationFn: async () => {
      setAuthError(null);
      const ctl = new AbortController();
      const cred = await identity.getCredential(ctl.signal);
      if (cred.kind === "signed-out") {
        setAuthError("Sign in to enroll a SpiderClaw platform.");
        return null;
      }
      if (cred.kind === "refused") {
        setAuthError("This account cannot enroll platforms. Sign out and sign in again.");
        return null;
      }
      if (cred.kind === "unavailable") {
        setAuthError("Your sign-in could not be confirmed right now. Please try again.");
        return null;
      }
      const data = await api.enroll(platformId.trim(), platformName.trim(), cred.token);
      if (!data.ok) {
        setAuthError(
          data.message
            ?? (data.status === 401
              ? "Sign in to enroll a SpiderClaw platform."
              : data.status === 403
                ? "You do not have permission to enroll or update this platform."
                : data.error ?? "Enrollment failed."),
        );
      }
      return data;
    },
    onSuccess: (data) => {
      if (!data) return;
      setResult(data);
      if (data.ok) void qc.invalidateQueries({ queryKey: ["zc-platforms"] });
    },
  });

  return (
    <div className="flex flex-col gap-4">
      {isSignedOut && (
        <div
          role="status"
          data-testid="prompt-enroll-signin"
          className="flex items-start gap-2.5 rounded-lg border border-amber-500/30 bg-amber-500/10 px-3.5 py-2.5 text-xs text-amber-200"
        >
          <Lock className="mt-0.5 h-3.5 w-3.5 shrink-0 text-amber-400" />
          <span>Sign in with an operator account using the sign-in button in the header before enrolling a platform.</span>
        </div>
      )}
      <div className="grid gap-3 sm:grid-cols-2">
        <div className="flex flex-col gap-1.5">
          <label className="font-mono text-[10px] uppercase tracking-wider text-muted-foreground">Platform ID *</label>
          <input value={platformId} onChange={e => setPlatformId(e.target.value)} placeholder="e.g. my-app-prod"
            className="rounded-lg border border-border/40 bg-muted/20 px-3 py-2 font-mono text-sm outline-none focus:border-primary/60 focus:ring-1 focus:ring-primary/30 transition-all placeholder:text-muted-foreground/40" />
        </div>
        <div className="flex flex-col gap-1.5">
          <label className="font-mono text-[10px] uppercase tracking-wider text-muted-foreground">Display Name</label>
          <input value={platformName} onChange={e => setPlatformName(e.target.value)} placeholder="e.g. My Production App"
            className="rounded-lg border border-border/40 bg-muted/20 px-3 py-2 font-mono text-sm outline-none focus:border-primary/60 focus:ring-1 focus:ring-primary/30 transition-all placeholder:text-muted-foreground/40" />
        </div>
      </div>
      <button onClick={() => enroll.mutate()} disabled={!platformId.trim() || enroll.isPending || isSignedOut || identity.loading}
        className="flex w-fit items-center gap-2 rounded-lg bg-primary px-4 py-2 text-sm font-bold text-primary-foreground transition-all hover:bg-primary/90 disabled:opacity-40">
        {enroll.isPending ? <><RefreshCw className="h-3.5 w-3.5 animate-spin" /> Enrolling…</> : <><Plus className="h-3.5 w-3.5" /> Enroll Platform</>}
      </button>

      {authError && (
        <div role="alert" data-testid="error-enroll-auth" className="flex items-start gap-2 rounded-lg border border-red-500/30 bg-red-500/10 px-3.5 py-2.5 text-xs text-red-200">
          <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-red-400" />
          <span>{authError}</span>
        </div>
      )}

      {result?.ok && result.token && result.sdkExample && (
        <motion.div initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} className="rounded-xl border border-emerald-500/30 bg-emerald-500/5 p-4">
          <div className="mb-2 flex items-center gap-2">
            <ShieldCheck className="h-4 w-4 text-emerald-400" />
            <span className="font-mono text-[11px] font-bold text-emerald-400">Enrolled — {result.name}</span>
          </div>
          <div className="flex flex-col gap-2">
            <div>
              <div className="font-mono text-[9px] uppercase tracking-wider text-muted-foreground mb-0.5">Platform Token (keep secret)</div>
              <div className="flex items-center gap-2">
                <code className="font-mono text-[10px] text-amber-400 break-all">{result.token}</code>
                <CopyButton text={result.token} />
              </div>
            </div>
            <div>
              <div className="font-mono text-[9px] uppercase tracking-wider text-muted-foreground mb-0.5">Chain Head</div>
              <code className="font-mono text-[10px] text-cyan-400">{result.chainHead}</code>
            </div>
            <div>
              <div className="font-mono text-[9px] uppercase tracking-wider text-muted-foreground mb-1">SDK heartbeat (curl)</div>
              <div className="group relative overflow-hidden rounded-lg border border-border/30 bg-card/60 p-2.5">
                <pre className="font-mono text-[9px] text-cyan-300 whitespace-pre-wrap break-all leading-relaxed">{result.sdkExample.curl}</pre>
                <CopyButton text={result.sdkExample.curl} />
              </div>
            </div>
          </div>
        </motion.div>
      )}
    </div>
  );
}

// ── Doc submit form ───────────────────────────────────────────────────────────

function DocSubmitForm({ categories, verticalOptions }: { categories: { key: string; label: string }[]; verticalOptions: string[] }) {
  const qc = useQueryClient();
  const identity = useActivityIdentity();
  const isSignedOut = !identity.loading && identity.key.endsWith(":signed-out");
  const [docTitle, setDocTitle] = useState("");
  const [category, setCategory] = useState(categories[0]?.key ?? "");
  const [selectedVerticals, setSelectedVerticals] = useState<string[]>([]);
  const [isCui, setIsCui] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);
  const [result, setResult] = useState<{ ok?: boolean; receiptId?: string; scoreDelta?: { vertical: string; label: string; before: number; after: number }[] } | null>(null);

  const submit = useMutation({
    onError: () => setAuthError("Could not reach the server. Document coverage was not confirmed."),
    mutationFn: async () => {
      setAuthError(null);
      const ctl = new AbortController();
      const cred = await identity.getCredential(ctl.signal);
      if (cred.kind === "signed-out") {
        setAuthError("Sign in to submit compliance training documents.");
        return null;
      }
      if (cred.kind === "refused") {
        setAuthError("This account cannot submit training documents. Sign out and sign in again.");
        return null;
      }
      if (cred.kind === "unavailable") {
        setAuthError("Your sign-in could not be confirmed right now. Please try again.");
        return null;
      }
      const data = await api.submitDoc(
        { docTitle: docTitle.trim(), category, verticals: selectedVerticals, isCui, piiLevel: isCui ? "cui" : "none" },
        cred.token,
      );
      if (!data.ok) {
        setAuthError(
          data.message
            ?? (data.status === 401
              ? "Sign in to submit compliance training documents."
              : data.status === 403
                ? "You do not have permission to submit training documents."
                : data.error ?? "Submission failed."),
        );
      }
      return data;
    },
    onSuccess: (data) => {
      if (!data) return;
      setResult(data);
      if (data.ok) { void qc.invalidateQueries({ queryKey: ["zc-train"] }); setDocTitle(""); setSelectedVerticals([]); }
    },
  });

  const toggleVertical = (v: string) => setSelectedVerticals(s => s.includes(v) ? s.filter(x => x !== v) : [...s, v]);
  const VERT_LABELS: Record<string, string> = { nuclear: "Nuclear", defense: "Defense", drone: "Drone/UAS", grid: "Grid", legal: "Legal", logistics: "Logistics", space: "Space" };

  return (
    <div className="flex flex-col gap-4">
      {isSignedOut && (
        <div
          role="status"
          data-testid="prompt-train-signin"
          className="flex items-start gap-2.5 rounded-lg border border-amber-500/30 bg-amber-500/10 px-3.5 py-2.5 text-xs text-amber-200"
        >
          <Lock className="mt-0.5 h-3.5 w-3.5 shrink-0 text-amber-400" />
          <span>Sign in with an operator account using the sign-in button in the header before submitting compliance training documents.</span>
        </div>
      )}
      <div className="grid gap-3 sm:grid-cols-2">
        <div className="flex flex-col gap-1.5">
          <label className="font-mono text-[10px] uppercase tracking-wider text-muted-foreground">Document Title *</label>
          <input value={docTitle} onChange={e => setDocTitle(e.target.value)} placeholder="e.g. CMMC Level 2 Access Control Policy"
            className="rounded-lg border border-border/40 bg-muted/20 px-3 py-2 text-sm outline-none focus:border-primary/60 focus:ring-1 focus:ring-primary/30 transition-all placeholder:text-muted-foreground/40" />
        </div>
        <div className="flex flex-col gap-1.5">
          <label className="font-mono text-[10px] uppercase tracking-wider text-muted-foreground">Category *</label>
          <select value={category} onChange={e => setCategory(e.target.value)}
            className="rounded-lg border border-border/40 bg-muted/20 px-3 py-2 text-sm outline-none focus:border-primary/60 transition-all">
            {categories.map(c => <option key={c.key} value={c.key}>{c.label}</option>)}
          </select>
        </div>
      </div>

      <div>
        <label className="font-mono text-[10px] uppercase tracking-wider text-muted-foreground">Applies to verticals</label>
        <div className="mt-2 flex flex-wrap gap-2">
          {verticalOptions.map(v => (
            <button key={v} type="button" onClick={() => toggleVertical(v)}
              className={cn("rounded-full border px-3 py-1 font-mono text-[10px] transition-all",
                selectedVerticals.includes(v) ? "border-primary/60 bg-primary/15 text-primary font-bold" : "border-border/30 bg-muted/20 text-muted-foreground hover:border-border/60"
              )}>{VERT_LABELS[v] ?? v}</button>
          ))}
        </div>
      </div>

      <label className="flex items-center gap-2 cursor-pointer w-fit">
        <div onClick={() => setIsCui(c => !c)} className={cn("h-5 w-9 rounded-full border transition-all relative",
          isCui ? "border-amber-500/60 bg-amber-500/20" : "border-border/40 bg-muted/20")}>
          <div className={cn("absolute top-0.5 h-4 w-4 rounded-full transition-all mx-0.5", isCui ? "translate-x-4 bg-amber-500" : "translate-x-0 bg-muted-foreground/60")} />
        </div>
        <span className="text-xs text-muted-foreground">This document handles CUI (Controlled Unclassified Information)</span>
      </label>

      <button onClick={() => submit.mutate()} disabled={!docTitle.trim() || selectedVerticals.length === 0 || submit.isPending || isSignedOut || identity.loading}
        className="flex w-fit items-center gap-2 rounded-lg bg-primary px-4 py-2 text-sm font-bold text-primary-foreground transition-all hover:bg-primary/90 disabled:opacity-40">
        {submit.isPending ? <><RefreshCw className="h-3.5 w-3.5 animate-spin" /> Submitting…</> : <><BookOpen className="h-3.5 w-3.5" /> Submit Document</>}
      </button>

      {authError && (
        <div role="alert" data-testid="error-train-auth" className="flex items-start gap-2 rounded-lg border border-red-500/30 bg-red-500/10 px-3.5 py-2.5 text-xs text-red-200">
          <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-red-400" />
          <span>{authError}</span>
        </div>
      )}

      {result?.ok && (
        <motion.div initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} className="rounded-xl border border-emerald-500/30 bg-emerald-500/5 p-4">
          <div className="mb-2 flex items-center gap-2">
            <ShieldCheck className="h-4 w-4 text-emerald-400" />
            <span className="font-mono text-[11px] font-bold text-emerald-400">Sealed — {result.receiptId}</span>
          </div>
          {result.scoreDelta && (
            <div className="flex flex-wrap gap-2">
              {result.scoreDelta.map(d => (
                <div key={d.vertical} className="flex items-center gap-1.5 rounded-lg border border-border/20 bg-muted/20 px-2.5 py-1">
                  <span className="font-mono text-[10px] text-foreground">{d.label}</span>
                  <span className="font-mono text-[10px] text-muted-foreground">{d.before}%</span>
                  <TrendingUp className="h-3 w-3 text-emerald-400" />
                  <span className="font-mono text-[10px] text-emerald-400 font-bold">{d.after}%</span>
                </div>
              ))}
            </div>
          )}
        </motion.div>
      )}
    </div>
  );
}

// ── Main component ─────────────────────────────────────────────────────────────

type Tab = "chains" | "verticals" | "platforms" | "train";

const TABS: { id: Tab; label: string; icon: typeof Activity }[] = [
  { id: "chains",    label: "Compliance Chains", icon: Activity },
  { id: "verticals", label: "Vertical Scores",   icon: TrendingUp },
  { id: "platforms", label: "Platforms",         icon: Server },
  { id: "train",     label: "Submit Training",   icon: BookOpen },
];

export default function ZeroClawCompliance() {
  const identity = useActivityIdentity();
  const [tab, setTab] = useState<Tab>("chains");
  const qc = useQueryClient();

  const { data: compliance, isLoading: cLoading, refetch: refetchC } = useQuery({ queryKey: ["zc-compliance"], queryFn: api.compliance, refetchInterval: 60_000 });
  const { data: train, isLoading: tLoading, refetch: refetchT } = useQuery({ queryKey: ["zc-train"], queryFn: api.trainStatus, refetchInterval: 60_000 });
  const { data: platforms, refetch: refetchP } = useQuery({ queryKey: ["zc-platforms"], queryFn: api.platforms, refetchInterval: 30_000 });

  const totalScore = train?.totalScore ?? 0;
  const chainCount = compliance?.chains.filter(c => c.status === "active").length ?? 0;
  const platformCount = platforms?.platforms.length ?? 0;

  return (
    <div className="min-h-screen bg-background text-foreground">

      {/* ── Hero ── */}
      <section className="border-b border-border/30 bg-gradient-to-b from-muted/20 to-background px-4 pb-10 pt-16">
        <div className="mx-auto max-w-5xl">
          <div className="mb-4 inline-flex items-center gap-2 rounded-full border border-border/30 bg-muted/20 px-3 py-1.5">
            <ShieldCheck className="h-3.5 w-3.5 text-primary" />
            <span className="font-mono text-[11px] font-bold uppercase tracking-widest text-muted-foreground">SpiderClaw · FAM-ZC · GP-#769–#884</span>
          </div>
          <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
            <div>
              <h1 className="mb-2 text-3xl font-black tracking-tight sm:text-4xl">
                SpiderClaw <span className="text-primary">Compliance Hub</span>
              </h1>
              <p className="max-w-xl text-base text-muted-foreground">
                Live compliance chain status, vertical training scores, and platform enrollment — 
                every event sealed with a chained receipt.
              </p>
            </div>

            {/* Scoreboard */}
            <div className="flex shrink-0 items-center gap-3 rounded-xl border border-border/30 bg-muted/20 px-4 py-3">
              <div className="flex flex-col items-center gap-0.5">
                <div className="font-mono text-2xl font-black text-foreground">{totalScore}%</div>
                <div className="font-mono text-[9px] uppercase text-muted-foreground">Avg Score</div>
              </div>
              <div className="h-8 w-px bg-border/30" />
              <div className="flex flex-col items-center gap-0.5">
                <div className="font-mono text-2xl font-black text-emerald-400">{chainCount}</div>
                <div className="font-mono text-[9px] uppercase text-emerald-400">Active Chains</div>
              </div>
              <div className="h-8 w-px bg-border/30" />
              <div className="flex flex-col items-center gap-0.5">
                <div className="font-mono text-2xl font-black text-cyan-400">{platformCount}</div>
                <div className="font-mono text-[9px] uppercase text-cyan-400">Platforms</div>
              </div>
            </div>
          </div>

          {/* Relay status banner */}
          {compliance && (
            <div className={cn("mt-4 flex items-center gap-3 rounded-xl border px-4 py-2.5",
              compliance.relay.online ? "border-emerald-500/20 bg-emerald-500/5" : "border-amber-500/20 bg-amber-500/5")}>
              <div className={cn("h-2 w-2 rounded-full", compliance.relay.online ? "bg-emerald-400" : "bg-amber-400")}
                style={{ boxShadow: compliance.relay.online ? "0 0 6px #10B98180" : "none" }} />
              <span className="font-mono text-[11px] font-bold" style={{ color: compliance.relay.online ? "#10B981" : "#F59E0B" }}>
                Relay {compliance.relay.online ? "Online" : "Offline"}{compliance.relay.relayId ? ` — ${compliance.relay.relayId}` : ""}
              </span>
              <span className="ml-auto font-mono text-[10px] text-muted-foreground">Chain head: {compliance.chainHead}</span>
            </div>
          )}
        </div>
      </section>

      <div className="mx-auto max-w-5xl px-4 py-8">

        {/* ── Tab bar ── */}
        <div className="mb-8 flex overflow-x-auto border-b border-border/30">
          {TABS.map(t => {
            const Icon = t.icon;
            return (
              <button key={t.id} onClick={() => setTab(t.id)}
                className={cn("flex items-center gap-2 whitespace-nowrap border-b-2 px-4 py-3 font-mono text-[11px] font-bold uppercase tracking-wide transition-all",
                  tab === t.id ? "border-primary text-primary" : "border-transparent text-muted-foreground hover:text-foreground"
                )}>
                <Icon className="h-3.5 w-3.5" />
                {t.label}
              </button>
            );
          })}
          <button onClick={() => { void refetchC(); void refetchT(); void refetchP(); }}
            className="ml-auto flex items-center gap-1.5 px-4 py-3 font-mono text-[10px] text-muted-foreground hover:text-foreground transition-colors">
            <RefreshCw className={cn("h-3.5 w-3.5", (cLoading || tLoading) ? "animate-spin" : "")} />
            Refresh
          </button>
        </div>

        <AnimatePresence mode="wait">
          <motion.div key={tab} initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -8 }} transition={{ duration: 0.15 }}>

            {/* ── CHAINS ── */}
            {tab === "chains" && (
              <div className="flex flex-col gap-6">
                <div>
                  <h2 className="mb-1 text-lg font-bold">Live Compliance Chains</h2>
                  <p className="text-sm text-muted-foreground">Six FAM-ZC receipt chains — each seals a compliance domain with an epoch-tagged HMAC. Active when the relay is online.</p>
                </div>
                {cLoading ? (
                  <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
                    {Array.from({ length: 6 }).map((_, i) => <div key={i} className="h-36 animate-pulse rounded-xl border border-border/20 bg-muted/10" />)}
                  </div>
                ) : compliance?.chains.length ? (
                  <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
                    {compliance.chains.map(c => <ChainCard key={c.acronym} chain={c} />)}
                  </div>
                ) : (
                  <div className="flex flex-col items-center gap-3 rounded-xl border border-dashed border-border/30 py-12 text-center">
                    <Activity className="h-8 w-8 text-muted-foreground/30" />
                    <p className="text-sm text-muted-foreground">No chain data. Is the API server running?</p>
                  </div>
                )}
              </div>
            )}

            {/* ── VERTICALS ── */}
            {tab === "verticals" && (
              <div className="flex flex-col gap-6">
                <div className="flex items-start justify-between">
                  <div>
                    <h2 className="mb-1 text-lg font-bold">Vertical Compliance Scores</h2>
                    <p className="text-sm text-muted-foreground">Training coverage across 7 deployment verticals. Submit compliance documents to increase scores.</p>
                  </div>
                  {train && <div className="flex flex-col items-center gap-0.5"><ScoreRing score={train.totalScore} size={56} /><div className="font-mono text-[9px] text-muted-foreground">Overall</div></div>}
                </div>
                {train?.verticals.length ? (
                  <div className="grid gap-3 sm:grid-cols-2">
                    {train.verticals.map(v => <VerticalCard key={v.id} v={v} />)}
                  </div>
                ) : (
                  <div className="grid gap-3 sm:grid-cols-2">
                    {Array.from({ length: 7 }).map((_, i) => <div key={i} className="h-24 animate-pulse rounded-xl border border-border/20 bg-muted/10" />)}
                  </div>
                )}

                {train?.history && train.history.length > 0 && (
                  <div>
                    <h3 className="mb-3 font-mono text-[11px] font-bold uppercase tracking-widest text-muted-foreground">Recent Training Documents</h3>
                    <div className="flex flex-col gap-1.5">
                      {train.history.slice(0, 10).map(d => (
                        <div key={d.id} className="flex items-center gap-3 rounded-lg border border-border/20 bg-muted/10 px-3 py-2">
                          <div className={cn("h-1.5 w-1.5 shrink-0 rounded-full", d.isCui ? "bg-amber-400" : "bg-emerald-400")} />
                          <span className="flex-1 truncate font-mono text-[10px] text-foreground">{d.docTitle}</span>
                          <span className="font-mono text-[9px] text-muted-foreground shrink-0">{new Date(d.submittedAt).toLocaleDateString()}</span>
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            )}

            {/* ── PLATFORMS ── */}
            {tab === "platforms" && (
              <div className="flex flex-col gap-6">
                <div>
                  <h2 className="mb-1 text-lg font-bold">Enrolled Platforms</h2>
                  <p className="text-sm text-muted-foreground">
                    Any system sending events to ZeroClaw gets a platform token and a chained receipt for each event.
                    Your app, your Pi, your IoT device — everything becomes auditable.
                  </p>
                </div>

                {platforms?.platforms.length ? (
                  <div className="flex flex-col gap-2">
                    {platforms.platforms.map(p => <PlatformRow key={p.id} p={p} />)}
                  </div>
                ) : (
                  <div className="flex flex-col items-center gap-3 rounded-xl border border-dashed border-border/30 py-8 text-center">
                    <Server className="h-8 w-8 text-muted-foreground/20" />
                    <p className="text-sm text-muted-foreground">No platforms enrolled yet</p>
                  </div>
                )}

                <div className="rounded-xl border border-primary/20 bg-primary/5 p-6">
                  <div className="mb-4 flex items-center gap-2">
                    <Plus className="h-4 w-4 text-primary" />
                    <span className="font-mono text-[11px] font-bold uppercase tracking-widest text-muted-foreground">Enroll a new platform</span>
                  </div>
                  <EnrollForm key={identity.key} categories={train?.categories ?? []} />
                </div>
              </div>
            )}

            {/* ── TRAIN ── */}
            {tab === "train" && (
              <div className="flex flex-col gap-6">
                <div>
                  <h2 className="mb-1 text-lg font-bold">Submit a Compliance Document</h2>
                  <p className="text-sm text-muted-foreground">
                    Upload a policy, procedure, or advisory that covers one of the compliance categories below.
                    An administrator can record document-category coverage. This does not train a model or establish compliance.
                  </p>
                </div>
                <div className="rounded-xl border border-border/30 bg-card/20 p-6">
                  {train ? (
                    <DocSubmitForm
                      key={identity.key}
                      categories={train.categories}
                      verticalOptions={train.verticals.map(v => v.id)}
                    />
                  ) : (
                    <div className="flex items-center gap-3 text-sm text-muted-foreground">
                      <RefreshCw className="h-4 w-4 animate-spin" /> Loading categories…
                    </div>
                  )}
                </div>

                <div className="rounded-xl border border-border/20 bg-muted/10 p-5">
                  <div className="mb-3 font-mono text-[10px] font-bold uppercase tracking-widest text-muted-foreground">What a document submission does</div>
                  <div className="grid gap-3 sm:grid-cols-3">
                    {[
                      { icon: Lock, color: "#6366F1", title: "Coverage record created", body: "The legacy submission record includes a chain tag; this page does not independently verify it." },
                      { icon: TrendingUp, color: "#10B981", title: "Category coverage updated", body: "The percentage counts registered categories, not implemented controls or compliance." },
                      { icon: Globe, color: "#F59E0B", title: "Administrator required", body: "These coverage records are deployment-wide. A heartbeat token cannot update them." },
                    ].map(({ icon: Icon, color, title, body }) => (
                      <div key={title} className="flex flex-col gap-2">
                        <div className="flex h-8 w-8 items-center justify-center rounded-lg border" style={{ borderColor: color + "40", backgroundColor: color + "12" }}>
                          <Icon className="h-4 w-4" style={{ color }} />
                        </div>
                        <div className="font-semibold text-sm">{title}</div>
                        <p className="text-xs text-muted-foreground leading-relaxed">{body}</p>
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            )}

          </motion.div>
        </AnimatePresence>

        {/* ── Nav links ── */}
        <div className="mt-10 flex flex-wrap gap-3">
          {[
            { label: "← Pi Fleet Dashboard", href: "/pi-fleet" },
            { label: "SpiderClaw C2 →", href: "/spiderclaw" },
          ].map(({ label, href }) => (
            <Link key={href} href={href}
              className="flex items-center gap-2 rounded-xl border border-border/30 px-4 py-2.5 text-sm text-muted-foreground hover:bg-muted/20 hover:text-foreground transition-all">
              {label}
            </Link>
          ))}
        </div>
      </div>
    </div>
  );
}
