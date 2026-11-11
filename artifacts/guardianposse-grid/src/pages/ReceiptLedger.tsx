/**
 * VeriGate Receipt Ledger
 *
 * Live read of the durable verigate_receipts table — every accepted attestation
 * receipt that has been ingested through this relay, newest first.
 */
import { useState, useEffect, useCallback } from "react";
import { API_BASE } from "@/lib/api";
import { AIGovAmbient } from "@/components/AIGovAmbient";

interface ReceiptRow {
  id: number;
  receiptId: string;
  contractVersion: string;
  inputHash: string;
  codebookVersion: string;
  verdict: "verified" | "caveated" | "rejected";
  confidence: number;
  latencyMicros: number;
  digest: string;
  issuedAt: string;
  relayStatus: string | null;
  ackVerified?: boolean;
  acceptanceStatus?: string;
  relayedAt: string | null;
  createdAt: string;
  checksRun: Array<{
    checkId: string;
    passed: boolean;
    severity: string;
    detail?: string;
    margin?: number;
  }>;
}

const VERDICT_STYLE: Record<string, string> = {
  verified: "border-primary/50 bg-primary/10 text-primary",
  caveated: "border-amber-500/50 bg-amber-500/10 text-amber-300",
  rejected: "border-red-500/50 bg-red-500/10 text-red-400",
};

class RestrictedReceiptAccessError extends Error {}

const signInHref = `${import.meta.env.BASE_URL}platform-login`;

function fmt_ago(iso: string) {
  const diff = Date.now() - Date.parse(iso);
  if (diff < 60_000) return `${Math.floor(diff / 1000)}s ago`;
  if (diff < 3_600_000) return `${Math.floor(diff / 60_000)}m ago`;
  if (diff < 86_400_000) return `${Math.floor(diff / 3_600_000)}h ago`;
  return new Date(iso).toLocaleDateString();
}

function ReceiptRow({ r, expanded, onToggle }: {
  r: ReceiptRow;
  expanded: boolean;
  onToggle: () => void;
}) {
  const failed = r.checksRun.filter(c => !c.passed);
  const passed = r.checksRun.filter(c => c.passed);
  return (
    <div className="border-b border-border last:border-b-0">
      <button
        onClick={onToggle}
        className="w-full text-left px-4 py-3 hover:bg-card/60 transition-colors"
      >
        <div className="flex flex-wrap items-center gap-2">
          <span className={`inline-flex rounded-sm border px-2 py-0.5 text-xs font-mono font-semibold ${VERDICT_STYLE[r.verdict] ?? "border-border text-muted-foreground"}`}>
            issuer: {r.verdict}
          </span>
          <span className="text-xs text-muted-foreground">
            {r.ackVerified ? "receipt-bound GP acknowledgement" : r.relayStatus === "relayed" ? "legacy relay marker — GP acceptance unverified" : "no GP acceptance"}
          </span>
          <span className="font-mono text-xs text-foreground">{r.receiptId.slice(0, 28)}…</span>
          <span className="font-mono text-xs text-muted-foreground ml-auto">{fmt_ago(r.issuedAt)}</span>
          <span className="font-mono text-xs text-muted-foreground">{r.confidence}%</span>
          <span className="text-muted-foreground text-xs">{expanded ? "▲" : "▼"}</span>
        </div>
      </button>

      {expanded && (
        <div className="px-4 pb-4 space-y-3">
          {/* Key fields */}
          <div className="grid grid-cols-2 sm:grid-cols-3 gap-x-6 gap-y-1.5 font-mono text-xs">
            {[
              ["contractVersion", r.contractVersion],
              ["codebookVersion", r.codebookVersion],
              ["confidence",      `${r.confidence}%`],
              ["latency",         `${(r.latencyMicros / 1000).toFixed(1)} ms`],
              ["relayStatus",     r.relayStatus ?? "—"],
              ["ackVerified",     r.ackVerified ? "receipt-bound acknowledgement only" : "no bound acknowledgement"],
              ["issuedAt",        new Date(r.issuedAt).toISOString()],
              ["inputHash",       r.inputHash.slice(0, 20) + "…"],
              ["digest",          r.digest.slice(0, 20) + "…"],
            ].map(([k, v]) => (
              <div key={k}>
                <span className="text-muted-foreground">{k} </span>
                <span className="text-foreground">{v}</span>
              </div>
            ))}
          </div>

          {/* Checks */}
          <div>
            <div className="text-xs font-mono uppercase tracking-[0.16em] text-muted-foreground mb-1.5">
              checks run ({r.checksRun.length} total · {passed.length} pass · {failed.length} fail)
            </div>
            <div className="flex flex-wrap gap-1.5">
              {r.checksRun.map(c => (
                <span
                  key={c.checkId}
                  title={c.detail ?? c.checkId}
                  className={`inline-flex items-center rounded-sm border px-2 py-0.5 text-xs font-mono ${
                    c.passed
                      ? "border-primary/30 bg-primary/5 text-primary"
                      : c.severity === "soft"
                      ? "border-amber-500/40 bg-amber-500/5 text-amber-300"
                      : "border-red-500/40 bg-red-500/5 text-red-400"
                  }`}
                >
                  {c.passed ? "✓" : "✗"} {c.checkId}
                  {typeof c.margin === "number" && (
                    <span className="ml-1 text-muted-foreground">({(c.margin * 100).toFixed(0)}%)</span>
                  )}
                </span>
              ))}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

export default function ReceiptLedger() {
  const [receipts, setReceipts] = useState<ReceiptRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [expanded, setExpanded] = useState<Set<string>>(new Set());
  const [limit, setLimit] = useState(50);
  const [restricted, setRestricted] = useState(false);

  const load = useCallback(async (n: number) => {
    setLoading(true);
    setError(null);
    setRestricted(false);
    try {
      // platform_token is issued by this app's login flow; the API independently
      // verifies it and enforces the admin-only ledger policy.
      const token = localStorage.getItem("platform_token");
      if (!token) throw new RestrictedReceiptAccessError("A verified admin session is required.");
      const res = await fetch(`${API_BASE}verigate/receipts?limit=${n}`, {
        headers: { Authorization: `Bearer ${token}` },
        signal: AbortSignal.timeout(10_000),
      });
      if (res.status === 401 || res.status === 403)
        throw new RestrictedReceiptAccessError("A verified admin session is required.");
      if (!res.ok) throw new Error(`Receipt ledger request failed (HTTP ${res.status}).`);
      const data = await res.json();
      if (!Array.isArray(data.receipts)) throw new Error("The receipt ledger returned an invalid response.");
      setReceipts(data.receipts ?? []);
    } catch (err: unknown) {
      if (err instanceof RestrictedReceiptAccessError) {
        setReceipts([]);
        setRestricted(true);
      }
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { load(limit); }, [load, limit]);

  const toggle = (id: string) => {
    setExpanded(prev => {
      const next = new Set(prev);
      next.has(id) ? next.delete(id) : next.add(id);
      return next;
    });
  };

  const verdictCounts = receipts.reduce<Record<string, number>>((acc, r) => {
    acc[r.verdict] = (acc[r.verdict] ?? 0) + 1;
    return acc;
  }, {});

  return (
    <div className="min-h-screen bg-background text-foreground">
      <AIGovAmbient />
      {/* Header */}
      <header className="border-b border-border bg-card/40 px-6 py-4">
        <div className="container mx-auto flex flex-wrap items-center justify-between gap-3">
          <div>
            <div className="text-xs font-mono uppercase tracking-[0.2em] text-muted-foreground mb-0.5">
              Guardian Posse · VeriGate
            </div>
            <h1 className="font-serif text-2xl font-bold tracking-tight">
              Receipt Ledger
            </h1>
          </div>
          <div className="flex items-center gap-3">
            <a
              href="/guardianposse-grid/soc2-readiness"
              className="text-xs font-mono text-muted-foreground hover:text-foreground transition-colors"
            >
              ← Readiness Dashboard
            </a>
            <a
              href="/guardianposse-grid/verigate-pi-testbed"
              className="text-xs font-mono text-muted-foreground hover:text-foreground transition-colors"
            >
              VeriGate Spec →
            </a>
          </div>
        </div>
      </header>

      <main className="container mx-auto px-6 py-8 max-w-5xl space-y-6">

        {/* Summary row */}
        {receipts.length > 0 && (
          <div className="grid grid-cols-2 sm:grid-cols-4 divide-x divide-border border border-border bg-card/40">
            {[
              { k: "Total receipts", v: String(receipts.length) },
              { k: "Verified",  v: String(verdictCounts["verified"]  ?? 0), cls: "text-primary" },
              { k: "Caveated",  v: String(verdictCounts["caveated"]  ?? 0), cls: "text-amber-300" },
              { k: "Rejected",  v: String(verdictCounts["rejected"]  ?? 0), cls: "text-red-400" },
            ].map(({ k, v, cls }) => (
              <div key={k} className="px-4 py-3 text-center">
                <div className="text-xs font-mono uppercase tracking-[0.18em] text-muted-foreground">{k}</div>
                <div className={`font-mono text-xl font-bold mt-0.5 ${cls ?? "text-foreground"}`}>{v}</div>
              </div>
            ))}
          </div>
        )}

        {/* Honest note */}
        <p className="text-xs text-muted-foreground max-w-3xl">
          These are issuer claims stored after schema, checksum, and freshness checks—not
          independently verified source verdicts. A <code className="font-mono text-xs">relayed</code> marker
          records an attempted delivery; only a matching receipt-bound acknowledgement establishes
          acceptance, and neither proves GP-side custody without a retained receiver record.
        </p>

        {/* Table */}
        <div className="border border-border bg-card/40">
          {/* Toolbar */}
          <div className="flex items-center justify-between px-4 py-2.5 border-b border-border">
            <span className="font-mono text-xs uppercase tracking-[0.15em] text-muted-foreground">
              {loading ? "Loading…" : `${receipts.length} receipt${receipts.length !== 1 ? "s" : ""}`}
            </span>
            <div className="flex items-center gap-2">
              <button
                onClick={() => load(limit)}
                className="text-xs font-mono text-muted-foreground hover:text-foreground transition-colors border border-border px-2 py-1"
              >
                ↻ refresh
              </button>
              {receipts.length >= limit && (
                <button
                  onClick={() => setLimit(n => n + 50)}
                  className="text-xs font-mono text-muted-foreground hover:text-foreground transition-colors border border-border px-2 py-1"
                >
                  load more
                </button>
              )}
            </div>
          </div>

          {loading ? (
            <div className="px-4 py-8 text-center text-sm text-muted-foreground animate-pulse">
              Loading receipt ledger…
            </div>
          ) : error ? (
            <div role="alert" className="px-4 py-6 text-sm text-red-400 font-mono space-y-2">
              {restricted ? (
                <>
                  <p>Restricted access — the shared receipt ledger is available only to signed-in admins.</p>
                  <a href={signInHref} className="inline-block underline underline-offset-2">
                    Sign in to the local Hub
                  </a>
                </>
              ) : (
                <p>Error: {error}</p>
              )}
            </div>
          ) : receipts.length === 0 ? (
            <div className="px-4 py-8 text-center space-y-2">
              <div className="text-muted-foreground text-sm">No receipts yet.</div>
              <div className="text-xs text-muted-foreground">
                Fire a test receipt from the{" "}
                <a href="/guardianposse-grid/readiness" className="text-primary underline underline-offset-2">
                  Readiness Dashboard
                </a>{" "}
                to see the first entry.
              </div>
            </div>
          ) : (
            receipts.map(r => (
              <ReceiptRow
                key={r.receiptId}
                r={r}
                expanded={expanded.has(r.receiptId)}
                onToggle={() => toggle(r.receiptId)}
              />
            ))
          )}
        </div>

        {/* Field Toolkit download */}
        <div className="border border-primary/40 bg-primary/5 px-5 py-4 flex flex-wrap items-center justify-between gap-4">
          <div>
            <div className="text-xs font-mono uppercase tracking-[0.2em] text-primary/92 mb-0.5">
              Field Toolkit · VG-HOW-001 · Rev. A
            </div>
            <div className="font-semibold text-foreground text-sm">
              How To: VeriGate Telemetry Verification &amp; Live Data Integration
            </div>
            <div className="text-xs text-muted-foreground mt-0.5 max-w-xl">
              Step-by-step guide: browser demo → 6-scenario smoke test → live Nucleus GQC SDK swap-in → RPi Docker deployment.
            </div>
          </div>
          <a
            href="/guardianposse-grid/field-toolkit/VG-HOW-001-VeriGate-Howto.pdf"
            download="VG-HOW-001-VeriGate-Howto.pdf"
            className="inline-flex items-center gap-2 border border-primary/60 bg-primary/10 hover:bg-primary/20 px-4 py-2.5 text-sm font-semibold text-primary transition-colors whitespace-nowrap"
          >
            <svg className="w-4 h-4 shrink-0" fill="none" stroke="currentColor" strokeWidth="2" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" d="M4 16v1a3 3 0 003 3h10a3 3 0 003-3v-1m-4-4l-4 4m0 0l-4-4m4 4V4" />
            </svg>
            Download PDF
          </a>
        </div>

        {/* Security notes */}
        <div className="border border-border bg-card/40 px-4 py-4 text-xs text-muted-foreground space-y-1.5">
          <div className="text-xs font-mono uppercase tracking-[0.18em] text-foreground mb-2">
            Pipeline integrity notes
          </div>
          <p>
            <strong className="text-foreground">Digest</strong> — SHA-256 over sorted-key canonicalized
            receipt body (all fields except <code className="font-mono text-xs">digest</code> itself).
            Proves integrity in transit; non-keyed, tamper-evident not tamper-proof.
          </p>
          <p>
            <strong className="text-foreground">Rate limits</strong> — 120 receipts/IP/min,
            600 receipts/min global ceiling. Header-independent global backstop prevents
            XFF-spoofed IP rotation from bypassing the per-IP cap.
          </p>
          <p>
            <strong className="text-foreground">Freshness window</strong> — receipts older than 10 min
            or more than 2 min in the future are rejected before persistence. Prevents replay
            attacks within the window; idempotent re-ingest via <code className="font-mono text-xs">receiptId</code> primary key.
          </p>
          <p>
            <strong className="text-foreground">Device keys</strong> — bearer tokens
            (<code className="font-mono text-xs">vgs_…</code>) bind a receipt to a registered
            edge node. Anonymous receipts are accepted but unattributed.
          </p>
        </div>
      </main>
    </div>
  );
}
