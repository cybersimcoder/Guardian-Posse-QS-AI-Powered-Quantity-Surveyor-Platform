// ChainEvidenceExplorer.tsx — Guardian Posse Evidence Chain Explorer
// Domain filter chips + receipt timeline — wires to verigate/receipts
// Route: /chain-evidence

import { useState, useCallback } from "react";
import { useQuery } from "@tanstack/react-query";
import { motion, AnimatePresence } from "framer-motion";
import {
  GitBranch, Filter, ChevronDown, ChevronUp, RefreshCw,
  CheckCircle2, AlertTriangle, XCircle, Loader2, Clock,
  Hash, Shield, Activity,
} from "lucide-react";
import { API_BASE } from "@/lib/api";
import { cn } from "@/lib/utils";

// ── Types ─────────────────────────────────────────────────────────────────────

interface CheckRun {
  checkId: string; passed: boolean; severity: string; detail?: string; margin?: number;
}

interface Receipt {
  id: number; receiptId: string; contractVersion: string; inputHash: string;
  codebookVersion: string; verdict: "verified" | "caveated" | "rejected";
  confidence: number; latencyMicros: number; digest: string;
  issuedAt: string; relayStatus: string | null; relayedAt: string | null; ackVerified?: boolean;
  createdAt: string; checksRun: CheckRun[];
}

interface ReceiptPage {
  receipts: Receipt[]; count: number;
}

class RestrictedReceiptAccessError extends Error {}

const signInHref = `${import.meta.env.BASE_URL}platform-login`;

// ── Domain filter chips ────────────────────────────────────────────────────────

const DOMAINS = [
  { id: "all",        label: "All Chains",          color: "text-foreground border-border" },
  { id: "nuclear",    label: "Nuclear Ops",          color: "text-amber-400 border-amber-400/50" },
  { id: "drone",      label: "Drone / BVLOS",        color: "text-sky-400 border-sky-400/50" },
  { id: "maritime",   label: "Maritime",             color: "text-blue-400 border-blue-400/50" },
  { id: "cmmc",       label: "CMMC / FedRAMP",       color: "text-violet-400 border-violet-400/50" },
  { id: "ai",         label: "AI Governance",        color: "text-pink-400 border-pink-400/50" },
  { id: "ot",         label: "OT / ICS",             color: "text-orange-400 border-orange-400/50" },
  { id: "supply",     label: "Supply Chain",         color: "text-emerald-400 border-emerald-400/50" },
] as const;

type DomainId = typeof DOMAINS[number]["id"];

// ── Helpers ────────────────────────────────────────────────────────────────────

function ago(iso: string) {
  const d = Date.now() - Date.parse(iso);
  if (d < 60_000) return `${Math.floor(d / 1000)}s ago`;
  if (d < 3_600_000) return `${Math.floor(d / 60_000)}m ago`;
  if (d < 86_400_000) return `${Math.floor(d / 3_600_000)}h ago`;
  return new Date(iso).toLocaleDateString();
}

const VERDICT_STYLE: Record<string, string> = {
  verified: "border-emerald-500/50 bg-emerald-500/10 text-emerald-400",
  caveated: "border-amber-500/50 bg-amber-500/10 text-amber-300",
  rejected: "border-red-500/50 bg-red-500/10 text-red-400",
};

const VERDICT_ICON: Record<string, React.ReactNode> = {
  verified: <CheckCircle2 className="w-3.5 h-3.5" />,
  caveated: <AlertTriangle className="w-3.5 h-3.5" />,
  rejected: <XCircle className="w-3.5 h-3.5" />,
};

// ── Receipt row ────────────────────────────────────────────────────────────────

function ReceiptCard({ r }: { r: Receipt }) {
  const [open, setOpen] = useState(false);
  const failed = r.checksRun.filter(c => !c.passed);
  const passed = r.checksRun.filter(c => c.passed);
  const latMs  = (r.latencyMicros / 1000).toFixed(1);

  return (
    <div className="border-b border-border last:border-b-0">
      <button onClick={() => setOpen(o => !o)}
        className="w-full flex items-center gap-3 px-4 py-3 text-left hover:bg-card/60 transition-colors">
        <span className={cn("flex items-center gap-1 text-[10px] font-bold font-mono px-1.5 py-0.5 rounded border shrink-0",
          VERDICT_STYLE[r.verdict])}>
          {VERDICT_ICON[r.verdict]}issuer: {r.verdict}
        </span>
        <span className="text-xs font-mono text-muted-foreground/70 shrink-0 hidden sm:inline">{r.receiptId.slice(0, 16)}…</span>
        <span className="text-xs text-muted-foreground flex-1 truncate">v{r.contractVersion} · {r.codebookVersion}</span>
        <span className="text-xs font-mono shrink-0">
          {Math.round(r.confidence * 100)}% · {latMs}ms
        </span>
        <span className="text-[10px] text-muted-foreground/60 font-mono shrink-0">{ago(r.issuedAt)}</span>
        {open ? <ChevronUp className="w-4 h-4 text-muted-foreground shrink-0" /> : <ChevronDown className="w-4 h-4 text-muted-foreground shrink-0" />}
      </button>

      <AnimatePresence>
        {open && (
          <motion.div initial={{ height: 0, opacity: 0 }} animate={{ height: "auto", opacity: 1 }}
            exit={{ height: 0, opacity: 0 }} transition={{ duration: 0.18 }} className="overflow-hidden">
            <div className="px-4 pb-4 pt-2 border-t border-border/40 space-y-3">
              <div className="grid grid-cols-2 gap-2 text-xs font-mono">
                <div><span className="text-muted-foreground">Input hash: </span><span className="text-foreground break-all">{r.inputHash.slice(0, 32)}…</span></div>
                <div><span className="text-muted-foreground">Digest: </span><span className="text-foreground break-all">{r.digest.slice(0, 32)}…</span></div>
                {r.relayStatus && <div><span className="text-muted-foreground">Relay marker: </span><span>{r.relayStatus}</span></div>}
                <div><span className="text-muted-foreground">GP acceptance: </span><span>{r.ackVerified ? "receipt-bound acknowledgement (custody not proven)" : "not verified"}</span></div>
                {r.relayedAt && <div><span className="text-muted-foreground">Relayed: </span><span>{ago(r.relayedAt)}</span></div>}
              </div>

              <div>
                <div className="text-xs text-muted-foreground mb-1.5">
                  Checks: <span className="text-emerald-400">{passed.length} passed</span>
                  {failed.length > 0 && <span className="text-red-400 ml-1">{failed.length} failed</span>}
                </div>
                <div className="grid grid-cols-2 sm:grid-cols-3 gap-1.5">
                  {r.checksRun.map(c => (
                    <div key={c.checkId} className={cn("text-[10px] font-mono px-2 py-1 rounded border flex items-center gap-1",
                      c.passed ? "border-emerald-500/30 bg-emerald-500/5 text-emerald-400" : "border-red-500/30 bg-red-500/5 text-red-400")}>
                      {c.passed ? "✓" : "✗"} {c.checkId}
                    </div>
                  ))}
                </div>
              </div>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}

// ── Main ──────────────────────────────────────────────────────────────────────

export default function ChainEvidenceExplorer() {
  const [domain, setDomain] = useState<DomainId>("all");
  const [page, setPage] = useState(0);

  const { data, isLoading, isError, error, refetch } = useQuery<ReceiptPage>({
    queryKey: ["verigate-receipts", domain, page],
    queryFn: async () => {
      const token = localStorage.getItem("platform_token");
      if (!token) throw new RestrictedReceiptAccessError("A verified admin session is required.");
      const params = new URLSearchParams({ limit: "50" });
      if (domain !== "all") params.set("domain", domain);
      const response = await fetch(`${API_BASE}verigate/receipts?${params}`, {
        headers: { Authorization: `Bearer ${token}` },
        credentials: "include",
      });
      if (response.status === 401 || response.status === 403)
        throw new RestrictedReceiptAccessError("A verified admin session is required.");
      if (!response.ok) throw new Error(`Receipt request failed (HTTP ${response.status}).`);
      const result = await response.json() as ReceiptPage;
      if (!Array.isArray(result.receipts) || typeof result.count !== "number")
        throw new Error("The receipt service returned an invalid response.");
      return result;
    },
    refetchInterval: 20_000,
    retry: false,
  });

  const receipts = data?.receipts ?? [];
  const total    = data?.count ?? 0;
  const restricted = error instanceof RestrictedReceiptAccessError;

  const verified = receipts.filter(r => r.verdict === "verified").length;
  const caveated = receipts.filter(r => r.verdict === "caveated").length;
  const rejected = receipts.filter(r => r.verdict === "rejected").length;

  return (
    <div className="min-h-screen text-foreground">
      <div className="container mx-auto max-w-5xl px-4 py-10 space-y-6">

        {/* Header */}
        <div className="space-y-1">
          <div className="flex items-center gap-2">
            <GitBranch className="w-6 h-6 text-cyan-400" />
            <h1 className="text-2xl font-bold tracking-tight">Chain Evidence Explorer</h1>
          </div>
          <p className="text-muted-foreground text-sm">
            Browse every VeriGate CRTA receipt ingested through this relay — filter by domain, inspect check-by-check results.
          </p>
        </div>

        {restricted && (
          <div role="alert" className="rounded-lg border border-amber-500/40 bg-amber-500/10 p-4 text-sm text-amber-200">
            <p className="font-semibold">Restricted access — the shared receipt history is available only to signed-in admins.</p>
            <a href={signInHref} className="mt-2 inline-block underline underline-offset-2">
              Sign in to the local Hub
            </a>
          </div>
        )}
        {isError && !restricted && (
          <div role="alert" className="rounded-lg border border-red-500/40 bg-red-500/10 p-4 text-sm text-red-200">
            Receipt history could not be loaded: {error instanceof Error ? error.message : "unknown error"}
          </div>
        )}

        {/* Stats */}
        {!isError && (
        <div className="grid grid-cols-4 gap-3">
          {[
            { label: "Total",    value: total,    color: "text-foreground" },
            { label: "Verified", value: verified,  color: "text-emerald-400" },
            { label: "Caveated", value: caveated,  color: "text-amber-400"  },
            { label: "Rejected", value: rejected,  color: "text-red-400"    },
          ].map(s => (
            <div key={s.label} className="rounded-lg border border-border bg-card/60 p-4 text-center">
              <div className={cn("text-2xl font-bold font-mono", s.color)}>{s.value}</div>
              <div className="text-xs text-muted-foreground mt-1">{s.label}</div>
            </div>
          ))}
        </div>
        )}

        {/* Domain filter chips */}
        {!isError && <div className="flex flex-wrap gap-2 items-center">
          <Filter className="w-4 h-4 text-muted-foreground shrink-0" />
          {DOMAINS.map(d => (
            <button key={d.id} onClick={() => { setDomain(d.id); setPage(0); }}
              className={cn("text-xs font-medium px-2.5 py-1 rounded-full border transition-colors",
                domain === d.id ? d.color + " bg-card/80" : "border-border text-muted-foreground hover:text-foreground")}>
              {d.label}
            </button>
          ))}
          <div className="flex-1" />
          <button onClick={() => refetch()} className="flex items-center gap-1 text-xs text-muted-foreground hover:text-foreground transition-colors ml-auto">
            <RefreshCw className="w-3 h-3" /> Refresh
          </button>
        </div>}

        {/* Receipt timeline */}
        {!isError && <div className="rounded-lg border border-border overflow-hidden bg-card/30">
          <div className="px-4 py-2.5 border-b border-border bg-card/50 flex items-center gap-2">
            <Activity className="w-4 h-4 text-muted-foreground" />
            <span className="text-sm font-medium">Receipt Timeline</span>
            <span className="text-xs text-muted-foreground ml-auto">{receipts.length} of {total} receipts</span>
          </div>

          {isLoading ? (
            <div className="flex items-center justify-center py-16">
              <Loader2 className="w-5 h-5 animate-spin text-primary" />
            </div>
          ) : receipts.length === 0 ? (
            <div className="text-center py-16 text-muted-foreground text-sm flex flex-col items-center gap-2">
              <Shield className="w-8 h-8 opacity-30" />
              <span>No receipts found for this filter.</span>
              <a href="/verigate-sovereign-bridge" className="text-primary text-xs hover:underline">Submit your first VeriGate transaction →</a>
            </div>
          ) : (
            <div>
              {receipts.map(r => <ReceiptCard key={r.id} r={r} />)}
            </div>
          )}
        </div>}

        {/* Pagination */}
        {!isError && total > 30 && (
          <div className="flex justify-center gap-3">
            <button onClick={() => setPage(p => Math.max(0, p - 1))} disabled={page === 0}
              className="px-4 py-2 rounded border border-border text-sm disabled:opacity-40 hover:bg-card/60 transition-colors">
              ← Previous
            </button>
            <span className="px-4 py-2 text-sm text-muted-foreground">Page {page + 1} of {Math.ceil(total / 30)}</span>
            <button onClick={() => setPage(p => p + 1)} disabled={(page + 1) * 30 >= total}
              className="px-4 py-2 rounded border border-border text-sm disabled:opacity-40 hover:bg-card/60 transition-colors">
              Next →
            </button>
          </div>
        )}

        {/* Quick links */}
        <div className="flex flex-wrap gap-3 text-xs text-muted-foreground">
          <a href="/receipts"                  className="text-primary hover:underline">Full Receipt Ledger →</a>
          <a href="/verigate-sovereign-bridge" className="text-primary hover:underline">VeriGate Bridge →</a>
          <a href="/full-chain-audit"          className="text-primary hover:underline">Full Chain Audit →</a>
          <a href="/lifecycle-evidence-spine"  className="text-primary hover:underline">Lifecycle Evidence Spine →</a>
        </div>
      </div>
    </div>
  );
}
