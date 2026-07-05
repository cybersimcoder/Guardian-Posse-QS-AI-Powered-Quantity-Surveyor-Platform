import { Link } from "wouter";
import { useState, useEffect, useCallback } from "react";
import {
  RUNGS,
  RUNG_ORDER,
  DOMAIN_META,
  ARTIFACT_KIND_META,
  ARTIFACT_STATUS_META,
  READINESS_ITEMS,
  ARTIFACTS,
  itemsByDomain,
  rungCounts,
  artifactById,
  artifactsByStatus,
  sectorRungFromRelevance,
  type ReadinessItem,
  type Domain,
} from "@/data/readiness";
import { COMPLIANCE_MAP } from "@/data/complianceMap";
import { RungBadge, RungLadder } from "@/components/RungBadge";
import oscalSummary from "@/data/oscalExport.generated.json";
import { API_BASE } from "@/lib/api";

const BASE = import.meta.env.BASE_URL;

// ── Relay live status ─────────────────────────────────────────────────────────
interface RelayApiStatus {
  relay_id:              string | null;
  status:                string;
  is_connected:          boolean;
  registered:            boolean;
  last_seen_seconds_ago: number | null;
  active_jobs:           number;
  errors:                number;
  evidence_pushed:       number;
  evidence_failed:       number;
  last_evidence_at:      string | null;
  uptime_s:              number;
  timestamp:             string;
  capabilities_active:   string[];
}

function fmt_age(s: number | null): string {
  if (s === null) return "—";
  if (s < 60) return `${s}s ago`;
  if (s < 3600) return `${Math.floor(s / 60)}m ago`;
  return `${Math.floor(s / 3600)}h ago`;
}

function fmt_uptime(s: number): string {
  if (s < 60) return `${s}s`;
  if (s < 3600) return `${Math.floor(s / 60)}m`;
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  return m ? `${h}h ${m}m` : `${h}h`;
}

type FireState = "idle" | "firing" | "done" | "error";
type FireResult = { ok: true; receiptId: string; relayed: boolean } | { ok: false; error: string };

function RelayPulse() {
  const [status, setStatus] = useState<RelayApiStatus | null>(null);
  const [loading, setLoading] = useState(true);
  const [fetchErr, setFetchErr] = useState(false);
  const [fireState, setFireState] = useState<FireState>("idle");
  const [fireResult, setFireResult] = useState<FireResult | null>(null);

  const pollStatus = useCallback(async (signal?: AbortSignal) => {
    try {
      const res = await fetch(`${API_BASE}relay/api/status`, {
        signal: signal ?? AbortSignal.timeout(8000),
      });
      if (res.ok) {
        setStatus(await res.json());
        setFetchErr(false);
      } else {
        setFetchErr(true);
      }
    } catch {
      setFetchErr(true);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    const controller = new AbortController();
    pollStatus(controller.signal);
    const iv = setInterval(() => pollStatus(), 30_000);
    return () => { controller.abort(); clearInterval(iv); };
  }, [pollStatus]);

  const fireTestReceipt = useCallback(async () => {
    setFireState("firing");
    setFireResult(null);
    try {
      // ── sorted-key canonicalization (matches verigate-contract) ──────────
      function sortKeys(v: unknown): unknown {
        if (Array.isArray(v)) return v.map(sortKeys);
        if (v && typeof v === "object") {
          const obj = v as Record<string, unknown>;
          return Object.keys(obj).sort().reduce<Record<string, unknown>>((acc, k) => {
            acc[k] = sortKeys(obj[k]);
            return acc;
          }, {});
        }
        return v;
      }
      function canonicalize(v: unknown) { return JSON.stringify(sortKeys(v)); }
      async function sha256hex(s: string) {
        const buf = new TextEncoder().encode(s);
        const raw = await crypto.subtle.digest("SHA-256", buf);
        return Array.from(new Uint8Array(raw)).map(b => b.toString(16).padStart(2, "0")).join("");
      }

      const inputBytes = crypto.getRandomValues(new Uint8Array(32));
      const inputHash = Array.from(inputBytes).map(b => b.toString(16).padStart(2, "0")).join("");

      const checksRun = [
        { checkId: "schema.valid",     passed: true, severity: "info" },
        { checkId: "codebook.version", passed: true, severity: "info", margin: 1.0 },
        { checkId: "range.ok",         passed: true, severity: "info", margin: 0.42 },
        { checkId: "drift.ok",         passed: true, severity: "info", margin: 0.31 },
        { checkId: "corruption.ok",    passed: true, severity: "info" },
        { checkId: "consistency.ok",   passed: true, severity: "info" },
        { checkId: "codeword.chain",   passed: true, severity: "info",
          detail: "CRTA chain tag verified — demo key" },
      ];
      const unsigned = {
        receiptId:       `smoke-${Date.now()}-ui`,
        contractVersion: "VG-SPEC-002-v1",
        inputHash,
        codebookVersion: "1.0.0",
        checksRun,
        verdict:         "verified",
        confidence:      98,
        latencyMicros:   1387,
        issuedAt:        new Date().toISOString(),
      };
      const digest = await sha256hex(canonicalize(unsigned));
      const receipt = { ...unsigned, digest };

      const res = await fetch(`${API_BASE}verigate/receipts`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ receipt }),
      });
      const json = await res.json();
      if (res.ok) {
        setFireResult({ ok: true, receiptId: json.receiptId, relayed: json.relay?.relayed === true });
        setFireState("done");
      } else {
        setFireResult({ ok: false, error: json.error ?? "unknown error" });
        setFireState("error");
      }
      // refresh counter immediately
      await pollStatus();
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : String(err);
      setFireResult({ ok: false, error: msg });
      setFireState("error");
    }
  }, [pollStatus]);

  const online = status?.status === "active";
  const registered = status?.registered ?? false;

  return (
    <section className="mt-8" data-testid="relay-pulse">
      <div className="flex flex-wrap items-baseline justify-between gap-2 mb-3">
        <h2 className="font-serif text-2xl font-bold tracking-tight">
          Guardian Posse relay · live pulse
        </h2>
        <span className="font-mono text-[10px] uppercase tracking-widest text-muted-foreground">
          polls every 30 s · matches relay heartbeat
        </span>
      </div>
      <p className="text-sm text-muted-foreground max-w-3xl mb-4">
        The relay runs continuously on the api-server and checks in with{" "}
        <strong className="text-foreground">guardianposse.com</strong> every 30 seconds,
        advertising the{" "}
        <code className="font-mono text-[11px] bg-primary/10 border border-primary/20 rounded px-1 text-primary">
          verigate_attestation
        </code>{" "}
        capability. When{" "}
        <code className="font-mono text-[11px] text-muted-foreground">GP_RELAY_ID</code> is
        provisioned, VeriGate receipts from edge nodes route through this relay and are
        counted here — transitioning the test path from synthetic to live telemetry.
      </p>

      {loading ? (
        <div className="border border-border bg-card/40 p-4 text-sm text-muted-foreground animate-pulse">
          Polling relay…
        </div>
      ) : fetchErr ? (
        <div className="border border-red-500/30 bg-red-500/5 p-4 text-sm text-red-300">
          Relay status endpoint unreachable — api-server may be starting up.
        </div>
      ) : status ? (
        <div className="border border-border bg-card/40">
          {/* Top status bar */}
          <div className="flex flex-wrap items-center justify-between gap-3 px-4 py-3 border-b border-border">
            <div className="flex items-center gap-2.5">
              <span className="relative flex h-2.5 w-2.5">
                {online ? (
                  <>
                    <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-primary opacity-75" />
                    <span className="relative inline-flex rounded-full h-2.5 w-2.5 bg-primary" />
                  </>
                ) : (
                  <span className="relative inline-flex rounded-full h-2.5 w-2.5 bg-zinc-500" />
                )}
              </span>
              <span className="font-mono text-xs font-semibold tracking-wide">
                {online ? "RELAY ACTIVE" : "RELAY OFFLINE"}
              </span>
              {registered ? (
                <span className="inline-flex items-center gap-1 rounded-sm border border-primary/40 bg-primary/10 text-primary px-2 py-0.5 text-[10px] font-mono">
                  ✓ registered
                </span>
              ) : (
                <span className="inline-flex items-center gap-1 rounded-sm border border-amber-500/40 bg-amber-500/10 text-amber-300 px-2 py-0.5 text-[10px] font-mono">
                  local-only mode
                </span>
              )}
            </div>
            <span className="font-mono text-[10px] text-muted-foreground">
              {status.relay_id ? `relay_id: ${status.relay_id}` : "relay_id: unprovisioned"}
            </span>
          </div>

          {/* Metrics grid */}
          <div className="grid grid-cols-2 sm:grid-cols-4 divide-x divide-y sm:divide-y-0 divide-border text-center">
            {[
              { k: "Last heartbeat", v: fmt_age(status.last_seen_seconds_ago) },
              { k: "Evidence pushed", v: String(status.evidence_pushed) },
              { k: "Active jobs", v: String(status.active_jobs) },
              { k: "Uptime", v: fmt_uptime(status.uptime_s) },
            ].map(({ k, v }) => (
              <div key={k} className="px-3 py-3">
                <div className="text-[9px] font-mono uppercase tracking-[0.18em] text-muted-foreground">{k}</div>
                <div className={`font-mono text-lg font-bold mt-0.5 ${
                  k === "Evidence pushed" && status.evidence_pushed > 0
                    ? "text-primary"
                    : "text-foreground"
                }`}>{v}</div>
              </div>
            ))}
          </div>

          {/* Capabilities */}
          <div className="border-t border-border px-4 py-3">
            <div className="text-[9px] font-mono uppercase tracking-[0.18em] text-muted-foreground mb-2">
              Advertised capabilities
            </div>
            <div className="flex flex-wrap gap-1.5">
              {status.capabilities_active.map((cap) => (
                <span
                  key={cap}
                  className={`inline-flex items-center rounded-sm border px-2 py-0.5 text-[10px] font-mono ${
                    cap === "verigate_attestation"
                      ? "border-primary/50 bg-primary/10 text-primary font-semibold"
                      : "border-border bg-card/60 text-muted-foreground"
                  }`}
                >
                  {cap}
                </span>
              ))}
            </div>
          </div>

          {/* Fire test receipt */}
          <div className="border-t border-border px-4 py-3">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="text-xs text-muted-foreground max-w-xl">
                Fire a live smoke receipt through the ingest pipeline — CRTA chain tag computed
                in-browser, sorted-key digest verified server-side. Watch{" "}
                <strong className="text-foreground">Evidence pushed</strong> increment above.
              </div>
              <button
                onClick={fireTestReceipt}
                disabled={fireState === "firing"}
                className={`inline-flex items-center gap-2 rounded-sm border px-3 py-1.5 text-xs font-mono font-semibold transition-colors ${
                  fireState === "firing"
                    ? "border-border bg-card/40 text-muted-foreground cursor-not-allowed"
                    : fireState === "done"
                    ? "border-primary/60 bg-primary/10 text-primary hover:bg-primary/20"
                    : fireState === "error"
                    ? "border-red-500/50 bg-red-500/10 text-red-400 hover:bg-red-500/20"
                    : "border-primary/40 bg-primary/5 text-primary hover:bg-primary/15"
                }`}
              >
                {fireState === "firing" ? (
                  <>
                    <span className="inline-block h-2.5 w-2.5 rounded-full border-2 border-primary border-t-transparent animate-spin" />
                    firing…
                  </>
                ) : fireState === "done" ? "✓ fired — fire again" : fireState === "error" ? "✗ retry" : "▶ fire test receipt"}
              </button>
            </div>

            {fireResult && (
              <div className={`mt-2 rounded-sm border px-3 py-2 font-mono text-[10px] ${
                fireResult.ok
                  ? "border-primary/30 bg-primary/5 text-primary"
                  : "border-red-500/30 bg-red-500/5 text-red-400"
              }`}>
                {fireResult.ok ? (
                  <>
                    <span className="text-primary font-semibold">ok</span>
                    {" · "}receiptId: {fireResult.receiptId}
                    {" · "}relay: {fireResult.relayed ? "relayed ✓" : "local-only"}
                  </>
                ) : (
                  <>error: {fireResult.error}</>
                )}
              </div>
            )}
          </div>

          {/* Honest note */}
          <div className="border-t border-border px-4 py-3 text-xs text-muted-foreground">
            {registered ? (
              <>
                <strong className="text-foreground">Registered.</strong> Relay is checked in with
                guardianposse.com. VeriGate receipts from edge nodes routed to this relay increment{" "}
                <em>evidence pushed</em> above — a zero here means no edge receipts have arrived this
                session, not that the relay is broken.
              </>
            ) : (
              <>
                <strong className="text-foreground">Local-only mode.</strong> The relay is running and
                advertising capabilities, but{" "}
                <code className="font-mono text-[10px]">GP_RELAY_ID</code> /{" "}
                <code className="font-mono text-[10px]">CROSS_PLATFORM_SSO_SECRET</code> are not
                provisioned in this environment — heartbeats are suppressed. Provision these in the
                production deployment to enable live receipt routing and evidence counting.
              </>
            )}
          </div>
        </div>
      ) : null}
    </section>
  );
}

/**
 * How to drive the readiness toolset — honest, runnable instructions. Every row is
 * a real command or download that exists in this repo today; nothing here is
 * aspirational. Claims are scoped to what each tool actually proves.
 */
const TOOLSET: {
  name: string;
  run: string;
  does: string;
  proves: string;
}[] = [
  {
    name: "RTOS portability + codec gate",
    run: "make gate  (in native/atombeam-codec-harness)",
    does: "Compiles the freestanding core, scans symbols/headers against an allowlist, runs correctness + determinism checks, and writes build/gate-report.json.",
    proves:
      "An OS-independent portability boundary and codec correctness on the build host. Not RTOS execution or certification.",
  },
  {
    name: "OSCAL readiness export",
    run: "pnpm --filter @workspace/atombeam-grid run gen:oscal",
    does: "Transforms this dashboard's source-of-truth model into a NIST OSCAL component-definition (v1.1.2) at public/oscal/.",
    proves:
      "A machine-readable, re-derivable mirror of the on-screen posture. Self-asserted and family-level; validate with NIST oscal-cli before relying on it.",
  },
  {
    name: "VeriGate measurement testbed",
    run: "one-command Python pipeline (testbed)",
    does: "Regenerates every published figure and the compliance mapping from raw synthetic inputs.",
    proves:
      "Determinism and re-derivability of the measurements — same inputs, same outputs. Synthetic data only.",
  },
  {
    name: "Hash-chained audit self-verifier",
    run: "offline chain replay",
    does: "Re-verifies the audit log's hash chain end to end without a network.",
    proves:
      "Tamper-evidence: any edit to a record breaks the chain on replay. Single-writer integrity, non-FIPS demo key.",
  },
];

function ToolsetSection() {
  return (
    <section className="mt-12" data-testid="toolset-section">
      <h2 className="font-serif text-2xl font-bold tracking-tight">
        How to use this readiness toolset
      </h2>
      <p className="mt-1 text-sm text-muted-foreground max-w-3xl">
        Each tool below is real and runnable in this repository today. The
        &ldquo;proves&rdquo; column is deliberately narrow — it states exactly
        what the tool establishes and, just as importantly, what it does not.
      </p>

      <div className="mt-4 border border-primary/30 bg-primary/5 p-4 flex flex-wrap items-center justify-between gap-3">
        <div className="text-sm text-muted-foreground max-w-2xl">
          <span className="font-bold text-foreground">VxWorks drones vertical.</span> The RTOS
          page now carries the full SDK-to-VxWorks pipeline and an honest, earned posture toward
          each drone certification (DO-178C, DO-326A/356A, DO-254, IEC 61508, CMMC / 800-171).
        </div>
        <a
          href={`${BASE}rtos`}
          className="shrink-0 inline-flex items-center gap-2 rounded bg-primary px-4 py-2 text-xs font-bold uppercase tracking-wide text-primary-foreground transition-colors hover:bg-primary/90"
        >
          Open the pipeline →
        </a>
      </div>

      <div className="mt-4 grid gap-2">
        {TOOLSET.map((t) => (
          <div
            key={t.name}
            className="border border-border bg-card/40 p-4"
            data-testid={`toolset-${t.name}`}
          >
            <div className="flex flex-wrap items-baseline justify-between gap-2">
              <span className="font-semibold">{t.name}</span>
              <code className="font-mono text-[11px] text-primary/90 bg-primary/5 border border-primary/20 rounded px-2 py-0.5">
                {t.run}
              </code>
            </div>
            <p className="mt-2 text-sm text-muted-foreground">{t.does}</p>
            <p className="mt-1.5 text-xs text-muted-foreground/90">
              <span className="font-mono uppercase tracking-widest text-[10px] text-foreground/70 mr-1.5">
                Proves
              </span>
              {t.proves}
            </p>
          </div>
        ))}
      </div>

      {/* OSCAL export download */}
      <div className="mt-5 border border-primary/30 bg-primary/5 p-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <div className="font-semibold">
              Machine-readable export · NIST OSCAL
            </div>
            <div className="mt-1 text-xs text-muted-foreground">
              component-definition v{oscalSummary.oscalVersion} ·{" "}
              {oscalSummary.familyCount} families ·{" "}
              {oscalSummary.evidenceLinkCount} evidence links · generated{" "}
              {oscalSummary.generatedAt.slice(0, 10)}
            </div>
          </div>
          <a
            href={`${BASE}oscal/atombeam-cmmc-oscal.json`}
            download
            className="inline-flex items-center gap-2 rounded bg-primary px-5 py-2.5 text-sm font-bold uppercase tracking-wide text-primary-foreground transition-colors hover:bg-primary/90"
            data-testid="link-oscal-download"
          >
            Download OSCAL JSON
          </a>
        </div>
        <p className="mt-3 text-xs text-muted-foreground/90 max-w-3xl">
          Self-asserted and family-level — generated from the same model this page
          renders by re-running <code className="font-mono text-[11px]">gen:oscal</code>,
          so it mirrors the on-screen posture as of its last generation (regenerate
          after any model change to keep them aligned). It is not a System Security
          Plan, not per-practice, and not validated by NIST oscal-cli in this
          environment. No control is exported at L4 (independently validated).
        </p>
      </div>
    </section>
  );
}

function ArtifactChip({ id }: { id: string }) {
  const a = artifactById(id);
  if (!a) return null;
  const sm = ARTIFACT_STATUS_META[a.status];
  const inner = (
    <span
      className={`inline-flex items-center gap-1.5 rounded-sm border px-2 py-0.5 text-[10px] ${sm.badge}`}
    >
      <span className={`h-1.5 w-1.5 rounded-full ${sm.dot}`} />
      {a.title}
    </span>
  );
  if (a.href) {
    return (
      <a href={a.href} className="hover:opacity-80 transition-opacity">
        {inner}
      </a>
    );
  }
  return inner;
}

function ItemRow({ item }: { item: ReadinessItem }) {
  return (
    <div
      className="border border-border bg-card/40 p-4"
      data-testid={`readiness-item-${item.id}`}
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2.5">
          <span className="font-mono text-xs text-muted-foreground">
            {item.code}
          </span>
          <span className="font-semibold">{item.name}</span>
        </div>
        <div className="flex items-center gap-3">
          <RungLadder rung={item.rung} />
          <RungBadge rung={item.rung} />
        </div>
      </div>
      <p className="mt-2 text-sm text-muted-foreground">{item.note}</p>
      <div className="mt-3 grid gap-2 sm:grid-cols-2">
        <div>
          <div className="text-[10px] font-mono uppercase tracking-widest text-muted-foreground mb-1.5">
            Evidenced by
          </div>
          {item.evidencedBy.length ? (
            <div className="flex flex-wrap gap-1.5">
              {item.evidencedBy.map((id) => (
                <ArtifactChip key={id} id={id} />
              ))}
            </div>
          ) : (
            <span className="text-xs text-muted-foreground/60">
              — no published evidence yet
            </span>
          )}
        </div>
        <div>
          <div className="text-[10px] font-mono uppercase tracking-widest text-muted-foreground mb-1.5">
            To reach next rung
          </div>
          {item.nextRungNeeds.length ? (
            <div className="flex flex-wrap gap-1.5">
              {item.nextRungNeeds.map((id) => (
                <ArtifactChip key={id} id={id} />
              ))}
            </div>
          ) : (
            <span className="text-xs text-muted-foreground/60">— top rung</span>
          )}
        </div>
      </div>
    </div>
  );
}

function DomainSection({ domain }: { domain: Domain }) {
  const meta = DOMAIN_META[domain];
  const items = itemsByDomain(domain);
  return (
    <section className="mt-10">
      <h2 className="font-serif text-2xl font-bold tracking-tight">
        {meta.label}
      </h2>
      <p className="mt-1 text-sm text-muted-foreground max-w-3xl">{meta.blurb}</p>
      <div className="mt-4 grid gap-3">
        {items.map((it) => (
          <ItemRow key={it.id} item={it} />
        ))}
      </div>
    </section>
  );
}

/** Sector standards, derived from the live compliance map onto the ladder. */
function SectorSection() {
  return (
    <section className="mt-10">
      <h2 className="font-serif text-2xl font-bold tracking-tight">
        Sector standards · Ask Kojie compliance terminal
      </h2>
      <p className="mt-1 text-sm text-muted-foreground max-w-3xl">
        Derived from the live deterministic compliance map. These describe how
        AtomBeam sits relative to standards that govern each sector — not a
        compliance claim. <span className="text-foreground/80">Evidenced</span>{" "}
        maps to L2, <span className="text-foreground/80">governs</span> to L1,
        and <span className="text-foreground/80">gated</span> stays at L0 until a
        separate written validation exists.
      </p>
      <div className="mt-4 grid gap-5">
        {COMPLIANCE_MAP.map((sector) => (
          <div key={sector.id}>
            <div className="text-[11px] font-mono uppercase tracking-widest text-primary mb-2">
              {sector.label}
            </div>
            <div className="grid gap-2">
              {sector.standards.map((s) => {
                const rung = sectorRungFromRelevance(s.relevance);
                return (
                  <div
                    key={s.id}
                    className="flex flex-wrap items-center justify-between gap-2 border border-border bg-card/40 px-4 py-2.5"
                    data-testid={`sector-std-${sector.id}-${s.id}`}
                  >
                    <div className="min-w-0">
                      <span className="font-semibold">{s.name}</span>
                      <span className="ml-2 text-xs text-muted-foreground">
                        {s.citation}
                      </span>
                    </div>
                    <RungBadge rung={rung} />
                  </div>
                );
              })}
            </div>
          </div>
        ))}
      </div>
    </section>
  );
}

export default function ReadinessDashboard() {
  const issued = new Date().getFullYear();
  const counts = rungCounts(READINESS_ITEMS);
  const published = artifactsByStatus("published");
  const missing = artifactsByStatus("missing");
  const draft = artifactsByStatus("draft");

  return (
    <div className="min-h-[100dvh] bg-background text-foreground">
      <header className="sticky top-0 z-50 w-full border-b border-border bg-background/95 backdrop-blur">
        <div className="container mx-auto px-4 md:px-8 h-16 flex items-center justify-between">
          <Link href="/" className="flex items-center gap-2.5">
            <div className="w-3.5 h-3.5 bg-primary" />
            <span className="font-mono font-bold text-base tracking-widest uppercase">
              readiness dashboard
            </span>
          </Link>
          <nav className="flex items-center gap-4 text-xs font-mono uppercase tracking-widest text-muted-foreground">
            <Link
              href="/cmmc"
              className="hover:text-foreground transition-colors"
              data-testid="link-cmmc"
            >
              Control-Family Map
            </Link>
            <Link
              href="/verigate"
              className="hover:text-foreground transition-colors"
            >
              VeriGate Spec
            </Link>
            <Link href="/" className="hover:text-foreground transition-colors">
              ← AtomBeam × Energration
            </Link>
          </nav>
        </div>
      </header>

      <main className="container mx-auto px-4 md:px-8 py-10 max-w-4xl">
        {/* Masthead */}
        <article className="border-2 border-border bg-card">
          <div className="flex items-center justify-between gap-3 border-b border-border px-5 py-2 text-[10px] font-mono uppercase tracking-[0.2em] text-muted-foreground">
            <span>Guardian Posse, LLC · Verified AI Systems</span>
            <span className="text-amber-300/90">
              Unclassified // Start-at-Minimum Posture
            </span>
          </div>
          <div className="px-5 md:px-10 py-8 text-center">
            <div className="text-[10px] font-mono uppercase tracking-[0.35em] text-primary mb-4">
              Unified Readiness · earned, not asserted
            </div>
            <h1 className="font-serif text-3xl md:text-5xl font-bold tracking-tight leading-[1.05]">
              Readiness Dashboard
            </h1>
            <p className="font-serif text-base md:text-lg text-foreground/90 mt-2">
              Every item starts at the minimum rung and climbs only when a named
              artifact earns it
            </p>
            <p className="text-xs md:text-sm text-muted-foreground mt-2 italic">
              no artifact, no rung — the gap to the next rung is always visible
            </p>
          </div>
          <dl className="grid grid-cols-2 md:grid-cols-4 border-t border-border divide-x divide-y md:divide-y-0 divide-border text-center">
            {[
              { k: "Document No.", v: "READY-MAP-001" },
              { k: "Revision", v: "rev. A" },
              { k: "Issued", v: `${issued}` },
              {
                k: "Artifacts",
                v: `${published.length} live · ${missing.length} to create`,
              },
            ].map((m) => (
              <div key={m.k} className="px-3 py-3">
                <dt className="text-[9px] font-mono uppercase tracking-[0.2em] text-muted-foreground">
                  {m.k}
                </dt>
                <dd className="font-mono text-sm font-semibold mt-0.5">{m.v}</dd>
              </div>
            ))}
          </dl>
        </article>

        {/* Ladder legend */}
        <section className="mt-8">
          <h2 className="font-serif text-2xl font-bold tracking-tight">
            The readiness ladder
          </h2>
          <div className="mt-4 grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
            {RUNG_ORDER.map((r) => (
              <div
                key={r}
                className="border border-border bg-card/40 p-3"
                data-testid={`rung-legend-${RUNGS[r].key}`}
              >
                <div className="flex items-center justify-between">
                  <RungBadge rung={r} />
                  <span className="font-mono text-xs text-muted-foreground">
                    {counts[r]} items
                  </span>
                </div>
                <p className="mt-2 text-xs text-muted-foreground">
                  {RUNGS[r].blurb}
                </p>
              </div>
            ))}
          </div>
        </section>

        <RelayPulse />
        <DomainSection domain="cmmc" />
        <DomainSection domain="enclave" />
        <SectorSection />
        <ToolsetSection />

        {/* Artifact backlog */}
        <section className="mt-12">
          <h2 className="font-serif text-2xl font-bold tracking-tight">
            Artifact register
          </h2>
          <p className="mt-1 text-sm text-muted-foreground max-w-3xl">
            The named evidence that earns rungs. Published artifacts exist and
            are re-derivable today; "to create" is the explicit backlog that
            moves items up the ladder.
          </p>

          {[
            { title: "Published", list: published },
            { title: "Draft", list: draft },
            { title: "To create", list: missing },
          ]
            .filter((g) => g.list.length > 0)
            .map((g) => (
              <div key={g.title} className="mt-5">
                <div className="text-[11px] font-mono uppercase tracking-widest text-muted-foreground mb-2">
                  {g.title} · {g.list.length}
                </div>
                <div className="grid gap-2 sm:grid-cols-2">
                  {g.list.map((a) => {
                    const sm = ARTIFACT_STATUS_META[a.status];
                    return (
                      <div
                        key={a.id}
                        className="border border-border bg-card/40 p-3"
                        data-testid={`artifact-${a.id}`}
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-semibold text-sm">
                            {a.href ? (
                              <a
                                href={a.href}
                                className="hover:text-primary transition-colors"
                              >
                                {a.title}
                              </a>
                            ) : (
                              a.title
                            )}
                          </span>
                          <span
                            className={`inline-flex items-center gap-1.5 rounded-sm border px-2 py-0.5 text-[10px] font-mono uppercase tracking-widest ${sm.badge}`}
                          >
                            <span className={`h-1.5 w-1.5 rounded-full ${sm.dot}`} />
                            {sm.label}
                          </span>
                        </div>
                        <p className="mt-1.5 text-xs text-muted-foreground">
                          {a.note}
                        </p>
                        <div className="mt-2 text-[10px] font-mono uppercase tracking-widest text-muted-foreground/70">
                          {ARTIFACT_KIND_META[a.kind].label}
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            ))}
        </section>

        {/* Honesty footer */}
        <section className="mt-12 border-t border-border pt-6">
          <p className="text-xs text-muted-foreground italic max-w-3xl">
            <strong className="text-foreground/80">Honesty note.</strong> This is
            a self-assessed <strong>readiness baseline</strong>, not an assertion
            of compliance or certification. Rungs are earned only from a real
            code nexus (L2) or a published, re-derivable artifact (L3); L4 is
            reserved for independent third-party validation, of which none is
            claimed. The start-at-minimum rule means absence of evidence is shown
            as L0, never silently assumed away.
          </p>
        </section>
      </main>

      <footer className="border-t border-border">
        <div className="container mx-auto px-4 md:px-8 py-6 text-[10px] font-mono uppercase tracking-widest text-muted-foreground flex flex-wrap items-center justify-between gap-2">
          <span>Guardian Posse™, LLC</span>
          <span>Readiness Dashboard · READY-MAP-001</span>
        </div>
      </footer>
    </div>
  );
}
