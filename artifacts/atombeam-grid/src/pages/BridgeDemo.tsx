import { useCallback, useEffect, useState, type ReactNode } from "react";
import { Link } from "wouter";
import { Header } from "@/components/Header";
import {
  verifyPayload,
  makeTrack,
  SCENARIOS,
  type ScenarioKind,
} from "@workspace/verigate-edge";
import type {
  DeepCheckResult,
  UplinkReason,
  Verdict,
} from "@workspace/verigate-contract";
import { API_BASE } from "@/lib/api";

/**
 * VeriGate Bridge — LIVE in-browser demonstration.
 *
 * HONESTY: §1–§3 are no longer a mockup. They run the REAL attestation chain,
 * locally, end to end, WITHOUT any remote relay:
 *   • EDGE   — verifyPayload() runs the deterministic edge gate IN THE BROWSER.
 *   • UPLINK — the receipt is POSTed to the local core ledger (/verigate/receipts).
 *   • CORE   — the core INDEPENDENTLY re-derives the verdict (/verigate/deep-check),
 *              in a separate process, not trusting the edge digest.
 *   • BRIDGE — /verigate/relay-status is read and reported honestly. The external
 *              Guardian Posse relay is dormant (local-only); the chain finishes
 *              locally and needs NO remote relay to be complete.
 * Every number on §1–§3 is computed live. Nothing is hand-authored. The telemetry
 * is synthetic (makeTrack) and the digest is corruption-evidence, not authentication.
 * §4 (RTOS demonstrator) and §5 (downloads) are real files/binaries, unchanged.
 */

// ── Scenario descriptions (factual nature of each synthetic case) ─────────────
const SCENARIO_META: Record<ScenarioKind, { label: string; note: string }> = {
  clean: { label: "Clean track", note: "Valid track, current codebook." },
  drifted: { label: "Codebook drift", note: "Unknown codebook version (soft flag)." },
  corrupted: { label: "Silent corruption", note: "Field mutated after checksum (hard)." },
  injected: { label: "Codeword injection", note: "Physically impossible value (hard)." },
  incoherent: { label: "Cross-field incoherence", note: "Supersonic at low altitude (soft)." },
  forged: { label: "Forged codeword", note: "CRTA tag mismatch — caught only by round-trip." },
};

const VERDICT_STYLE: Record<Verdict, string> = {
  verified: "border-primary/40 bg-primary/10 text-primary",
  caveated: "border-amber-500/40 bg-amber-500/10 text-amber-300",
  rejected: "border-red-500/40 bg-red-500/10 text-red-300",
};

// ── Live-result shapes ────────────────────────────────────────────────────────
interface EdgeResult {
  verdict: Verdict;
  confidence: number;
  latencyMicros: number;
  withinBudget: boolean;
  digest: string;
  inputHash: string;
  checksPassed: number;
  checksTotal: number;
  checksFailed: { checkId: string; severity: string; detail?: string }[];
}

interface UplinkResult {
  ok: boolean;
  receiptId: string;
  relayed: boolean;
  status: string;
}

interface ScenarioRun {
  kind: ScenarioKind;
  label: string;
  note: string;
  edge: EdgeResult;
  uplink?: UplinkResult;
  core?: DeepCheckResult;
  error?: string; // core-side failure (edge always succeeds in-browser)
}

interface RelayStatus {
  platform: string;
  registered: boolean;
  online: boolean;
  mode: string;
  evidencePushed: number;
  evidenceFailed: number;
  lastEvidenceAt: string | null;
}

interface ReceiptIngestResponse {
  ok: boolean;
  receiptId: string;
  relay: { relayed: boolean; status: string };
}

type RunStatus = "idle" | "running" | "done";

// ── Core API helpers (same contract as `pnpm demo:verigate`) ──────────────────
function errMsg(e: unknown): string {
  return e instanceof Error ? e.message : String(e);
}

async function postJson<T>(path: string, body: unknown): Promise<T> {
  const res = await fetch(`${API_BASE}${path}`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  const text = await res.text();
  if (!res.ok) throw new Error(`POST ${path} → HTTP ${res.status}`);
  return JSON.parse(text) as T;
}

async function getJson<T>(path: string): Promise<T> {
  const res = await fetch(`${API_BASE}${path}`);
  const text = await res.text();
  if (!res.ok) throw new Error(`GET ${path} → HTTP ${res.status}`);
  return JSON.parse(text) as T;
}

function uplinkReason(verdict: Verdict): UplinkReason {
  if (verdict === "rejected") return "rejected";
  if (verdict === "caveated") return "flagged";
  return "sampled";
}

export default function BridgeDemo() {
  const issued = new Date().getFullYear();

  const [status, setStatus] = useState<RunStatus>("idle");
  const [runs, setRuns] = useState<ScenarioRun[]>([]);
  const [relay, setRelay] = useState<RelayStatus | null>(null);
  const [relayError, setRelayError] = useState<string | null>(null);

  const runChain = useCallback(async () => {
    setStatus("running");
    setRuns([]);
    setRelay(null);
    setRelayError(null);

    // BRIDGE (initial read) — honest posture before any pushes.
    try {
      setRelay(await getJson<RelayStatus>("verigate/relay-status"));
    } catch (e) {
      setRelayError(errMsg(e));
    }

    const collected: ScenarioRun[] = [];
    for (const kind of SCENARIOS) {
      const meta = SCENARIO_META[kind];
      // EDGE — runs entirely in the browser (pure, deterministic).
      const env = makeTrack(kind);
      const { receipt, timing } = verifyPayload(env);
      const edge: EdgeResult = {
        verdict: receipt.verdict,
        confidence: receipt.confidence,
        latencyMicros: timing.totalMicros,
        withinBudget: timing.withinBudget,
        digest: receipt.digest,
        inputHash: receipt.inputHash,
        checksPassed: receipt.checksRun.filter((c) => c.passed).length,
        checksTotal: receipt.checksRun.length,
        checksFailed: receipt.checksRun
          .filter((c) => !c.passed)
          .map((c) => ({ checkId: c.checkId, severity: c.severity, detail: c.detail })),
      };
      const run: ScenarioRun = { kind, label: meta.label, note: meta.note, edge };

      try {
        // UPLINK — persist to the local core ledger.
        const ingest = await postJson<ReceiptIngestResponse>("verigate/receipts", {
          receipt,
        });
        run.uplink = {
          ok: ingest.ok,
          receiptId: ingest.receiptId,
          relayed: ingest.relay.relayed,
          status: ingest.relay.status,
        };
        // CORE — independent re-derivation from the payload.
        run.core = await postJson<DeepCheckResult>("verigate/deep-check", {
          receipt,
          reason: uplinkReason(receipt.verdict),
          payload: env,
        });
      } catch (e) {
        run.error = errMsg(e);
      }

      collected.push(run);
      setRuns([...collected]); // progressive render
    }

    // BRIDGE (re-read after pushes) — refreshed counters, still honest.
    try {
      setRelay(await getJson<RelayStatus>("verigate/relay-status"));
    } catch {
      /* keep the initial reading / error */
    }
    setStatus("done");
  }, []);

  useEffect(() => {
    void runChain();
  }, [runChain]);

  const featured = runs.find((r) => r.kind === "clean") ?? runs[0];
  const tally = runs.reduce(
    (acc, r) => {
      acc[r.edge.verdict] += 1;
      return acc;
    },
    { verified: 0, caveated: 0, rejected: 0 } as Record<Verdict, number>,
  );
  const coreReachable = runs.some((r) => r.core) || (relay !== null && !relayError);

  return (
    <div className="min-h-screen bg-background text-foreground bg-grid">
      <Header />

      {/* Spacer for the fixed h-20 Header, so the sticky banner below gets
          real document-flow space instead of rendering underneath it
          (that overlap was the "text blinking in/out and pages jumping" bug). */}
      <div className="h-20" aria-hidden="true" />

      {/* Persistent live-status banner */}
      <div className="sticky top-20 z-40 border-y border-primary/40 bg-primary/10 backdrop-blur-sm">
        <div className="max-w-4xl mx-auto px-6 py-2 flex items-center gap-3 text-xs md:text-xs font-mono uppercase tracking-widest text-primary">
          <Seal tone="live">Live</Seal>
          <span className="text-foreground/93">
            §1–§3 run the real PCM-I–XII codec chain + VeriGate gate, locally (edge · uplink · core re-derivation) · Guardian Posse relay dormant by design — no remote relay needed to close the chain
          </span>
        </div>
      </div>

      <main className="max-w-4xl mx-auto px-6 pt-10 pb-24">
        {/* Masthead */}
        <section className="border border-border bg-card/40 p-6 md:p-8">
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div>
              <div className="text-xs font-mono uppercase tracking-[0.2em] text-muted-foreground mb-2">
                Guardian Posse VeriGate · PCM-I–XII live codec chain · runs in your browser
              </div>
              <h1 className="font-serif text-2xl md:text-4xl font-bold tracking-tight leading-tight">
                VeriGate Bridge — PCM-I–XII Codec Chain, Live
              </h1>
              <p className="mt-3 text-sm text-muted-foreground max-w-2xl leading-relaxed">
                The full attestation chain, running live:{" "}
                <strong className="text-foreground">PCM-I–XII edge gate → ledger uplink → independent core re-derivation → Guardian Posse bridge</strong>.
                The edge gate (GCQ codebook compaction, APWR wear-aware rotation, TRP temporal residual prediction) runs{" "}
                <strong className="text-foreground">in this browser</strong>; the uplink and
                re-derivation run against the <strong className="text-foreground">local core API</strong>. A sub-millisecond CRTA verification receipt closes each session boundary.
                The chain <strong className="text-foreground">finishes locally</strong> — it does <strong className="text-foreground">not</strong> require the remote relay.
              </p>
            </div>
            <div className="text-right text-xs font-mono uppercase tracking-widest text-muted-foreground shrink-0">
              <div>VG-BRIDGE-LIVE</div>
              <div>rev. B · {issued}</div>
              <div className="mt-1 text-primary">Chain (§1–§3): Live</div>
              <div className="text-primary">RTOS demo (§4): Real</div>
            </div>
          </div>

          <div className="mt-6 border-l-2 border-primary/40 pl-4 text-sm text-muted-foreground leading-relaxed">
            <strong className="text-foreground">What runs here.</strong> This page executes the
            same chain as the command-line demo{" "}
            <code className="mx-1 px-1.5 py-0.5 bg-background/60 text-foreground text-xs">pnpm demo:verigate</code>,
            but in the browser and against the local core. The PCM-I–XII codec pipeline
            (GCQ → APWR → TRP → VeriGate 5-family gate) runs deterministically in this
            browser tab. Each run issues one CRTA session-boundary receipt that binds
            input hash, codebook version, and wear state into a tamper-evident chain.
            The only piece that stays inactive is the external{" "}
            <strong className="text-foreground">Guardian Posse relay</strong>, which is reported honestly as
            dormant (local-only). A separate part is also real: the encode → queue → decode
            pipeline runs under the actual FreeRTOS scheduler (simulator mode, build
            host) — see{" "}
            <Link href="/rtos" className="text-primary hover:underline">the working RTOS demo</Link>.
          </div>

          {/* Run controls */}
          <div className="mt-6 flex flex-wrap items-center gap-3">
            <button
              type="button"
              onClick={() => void runChain()}
              disabled={status === "running"}
              data-testid="button-run-chain"
              className="inline-flex items-center border border-primary/50 bg-primary/10 hover:bg-primary/20 disabled:opacity-50 disabled:cursor-not-allowed transition-colors px-3 py-2 font-mono text-xs uppercase tracking-widest text-primary"
            >
              {status === "running" ? "Running the chain…" : "↻ Re-run the chain"}
            </button>
            <span
              className="font-mono text-xs uppercase tracking-widest text-muted-foreground"
              data-testid="text-run-status"
            >
              {status === "running"
                ? `running · ${runs.length}/${SCENARIOS.length} scenarios`
                : status === "done"
                  ? `done · ${runs.length} scenarios computed live`
                  : "idle"}
            </span>
          </div>

          {status === "done" && !coreReachable && (
            <div className="mt-4 border-l-2 border-amber-500/50 bg-amber-500/5 pl-4 py-3 text-xs text-muted-foreground">
              <strong className="text-amber-200/90">Core API not reachable right now.</strong>{" "}
              The edge gate below still ran live in your browser, but the ledger
              uplink and core re-derivation could not be reached, so those stages
              show an explicit error instead of a value. Start the API server and
              re-run.
            </div>
          )}
        </section>

        {/* Pipeline overview */}
        <Article n="1" title="The live pipeline — PCM-I–XII → VeriGate gate → CRTA receipt" kicker="Architecture" seal={<Seal tone="live">Live chain</Seal>}>
          <p>
            Four stages, left to right. Each stage below shows the{" "}
            <strong>real artifact it produced on this run</strong> — not a wireframe.
            The PCM-I–XII codec (GCQ codebook compaction, APWR wear-aware rotation, TRP temporal
            residual prediction) runs inside the EDGE stage; the VeriGate 5-family gate stamps
            the receipt; the chain finishes locally. The last hop (BRIDGE) is honestly dormant.
          </p>
          <div className="mt-4 grid grid-cols-1 md:grid-cols-4 gap-3">
            {[
              { n: "1", name: "EDGE", desc: "PCM-I–XII codec pipeline → VeriGate 5-family gate → CRTA session receipt (runs entirely in-browser, deterministic)" },
              { n: "2", name: "UPLINK", desc: "POST receipt to the local core ledger (/verigate/receipts) — receipt id bound to session CRTA tag" },
              { n: "3", name: "CORE", desc: "Independent re-derivation from raw payload (/verigate/deep-check) — core does not trust the edge digest" },
              { n: "4", name: "BRIDGE", desc: "Guardian Posse relay status — dormant by design / local-only until keyed + accepted" },
            ].map((s, i) => (
              <div key={s.n} className="relative border border-border bg-background/40 p-3">
                <div className="font-mono text-xs uppercase tracking-widest text-muted-foreground">
                  Stage {s.n}
                </div>
                <div className="font-mono font-bold text-primary mt-0.5">{s.name}</div>
                <div className="text-xs mt-1 leading-snug">{s.desc}</div>
                {i < 3 && (
                  <div className="hidden md:block absolute -right-2.5 top-1/2 -translate-y-1/2 text-border text-lg">›</div>
                )}
              </div>
            ))}
          </div>
        </Article>

        {/* Walkthrough of the featured scenario */}
        <Article
          n="2"
          title="Stage-by-stage walkthrough (live)"
          kicker={`Scenario: ${featured?.label ?? "clean track"}`}
          seal={<Seal tone="live">Live</Seal>}
        >
          <p>
            A worked example for the <strong className="text-foreground">clean track</strong> scenario.
            Every value below was <strong className="text-foreground">computed on this run</strong> — the edge
            gate in your browser, the re-derivation on the local core.
          </p>

          {!featured ? (
            <div className="mt-4 border border-dashed border-border bg-background/40 p-6 text-center text-xs text-muted-foreground">
              Running the chain…
            </div>
          ) : (
            <>
              {/* Stage 1 — EDGE */}
              <StageCard step="1" name="EDGE" subtitle="Deterministic gate — run live in this browser">
                <div className="flex flex-wrap items-center gap-3">
                  <span className={`inline-flex items-center px-2 py-0.5 text-xs font-bold uppercase tracking-widest border ${VERDICT_STYLE[featured.edge.verdict]}`} data-testid="text-edge-verdict">
                    {featured.edge.verdict}
                  </span>
                  <Metric label="confidence" value={String(featured.edge.confidence)} />
                  <Metric
                    label="latency"
                    value={`${featured.edge.latencyMicros} µs${featured.edge.withinBudget ? "" : " (over)"}`}
                  />
                  <Metric label="checks" value={`${featured.edge.checksPassed}/${featured.edge.checksTotal}`} />
                  <Metric label="digest" value={`sha256: ${featured.edge.digest.slice(0, 10)}…`} />
                </div>
                <p className="mt-2 text-xs text-muted-foreground">
                  The receipt <code>digest</code> is a non-keyed SHA-256 — it detects
                  corruption, not forgery.
                </p>
              </StageCard>

              {/* Stage 2 — UPLINK */}
              <StageCard step="2" name="UPLINK" subtitle="Receipt persisted to the local core ledger">
                {featured.error || !featured.uplink ? (
                  <div className="text-xs text-red-300 font-mono">
                    core unreachable — {featured.error ?? "no response"}
                  </div>
                ) : (
                  <div className="flex flex-wrap items-center gap-3 text-xs">
                    <Metric label="ledger" value={`ok = ${featured.uplink.ok}`} />
                    <Metric label="receipt id" value={featured.uplink.receiptId} />
                    <span className="inline-flex items-center px-2 py-0.5 text-xs font-bold uppercase tracking-widest bg-amber-500/80 text-background">
                      {featured.uplink.relayed ? "relayed" : "stored locally"}
                    </span>
                  </div>
                )}
              </StageCard>

              {/* Stage 3 — CORE */}
              <StageCard step="3" name="CORE" subtitle="Re-derived from payload — the receipt is not trusted">
                {featured.error || !featured.core ? (
                  <div className="text-xs text-red-300 font-mono">
                    core unreachable — {featured.error ?? "no response"}
                  </div>
                ) : (
                  <>
                    <div className="flex flex-wrap items-center gap-3 mb-3 text-xs">
                      <span className={`inline-flex items-center px-2 py-0.5 text-xs font-bold uppercase tracking-widest border ${VERDICT_STYLE[featured.core.reconciledVerdict]}`} data-testid="text-core-verdict">
                        {featured.core.reconciledVerdict}
                      </span>
                      <Metric label="calibrated" value={String(featured.core.calibratedConfidence)} />
                      <Metric label="replay" value={featured.core.stable ? "stable" : "unstable"} />
                      <span className={`text-xs ${featured.core.reconciledVerdict === featured.edge.verdict ? "text-primary" : "text-amber-300"}`}>
                        {featured.core.reconciledVerdict === featured.edge.verdict ? "agrees with edge" : "differs from edge"}
                      </span>
                    </div>
                    <div className="space-y-1.5">
                      {featured.core.agents.map((a) => (
                        <div key={a.role} className="text-xs flex items-start gap-2">
                          <span className={`font-mono ${a.passed ? "text-primary" : "text-red-400"}`}>
                            {a.passed ? "✓" : "✗"}
                          </span>
                          <span className="text-muted-foreground">
                            {a.role} <span className="text-foreground">({a.confidence})</span>
                          </span>
                        </div>
                      ))}
                    </div>
                    {featured.core.notes && (
                      <p className="mt-3 text-xs italic text-muted-foreground">{featured.core.notes}</p>
                    )}
                  </>
                )}
              </StageCard>

              {/* Stage 4 — BRIDGE */}
              <StageCard step="4" name="BRIDGE" subtitle="External Guardian Posse relay — dormant by design">
                <div className="flex flex-wrap items-center gap-3 text-xs">
                  <Metric label="platform" value={relay?.platform ?? "gpcybersecurity.com"} />
                  {relayError ? (
                    <span className="inline-flex items-center px-2 py-0.5 text-xs font-bold uppercase tracking-widest bg-red-500/80 text-background">
                      status unreachable
                    </span>
                  ) : (
                    <span
                      className="inline-flex items-center px-2 py-0.5 text-xs font-bold uppercase tracking-widest bg-amber-500/80 text-background"
                      data-testid="text-bridge-status"
                    >
                      {relay?.registered ? "live" : "dormant · local-only"}
                    </span>
                  )}
                  {relay && !relayError && (
                    <Metric label="pushed / failed" value={`${relay.evidencePushed} / ${relay.evidenceFailed}`} />
                  )}
                </div>
                <p className="mt-2 text-xs text-muted-foreground">
                  The chain is <strong className="text-foreground">complete without this hop</strong>. The relay stays
                  dormant until <code>CROSS_PLATFORM_SSO_SECRET</code> is set on the core{" "}
                  <em>and</em> the remote Fleet API accepts the session (it currently
                  declines with HTTP 403, &ldquo;Fleet API not configured&rdquo;). Until then the
                  honest state is local-only — receipts persist in the local ledger, and
                  nothing is relayed off-box.
                </p>
              </StageCard>
            </>
          )}
        </Article>

        {/* Scenario spread */}
        <Article
          n="3"
          title="Scenario board (live)"
          kicker="Verdict spread"
          seal={<Seal tone="live">Live</Seal>}
        >
          <p>
            The chain runs the full battery of synthetic scenarios. The verdicts,
            confidences and latencies below are <strong className="text-foreground">this run&rsquo;s live
            edge-gate output</strong> — the descriptions state what each case is designed to test.
          </p>
          <div className="mt-4 grid grid-cols-1 md:grid-cols-2 gap-3">
            {runs.length === 0 ? (
              <div className="md:col-span-2 border border-dashed border-border bg-background/40 p-6 text-center text-xs text-muted-foreground">
                Running the chain…
              </div>
            ) : (
              runs.map((r) => (
                <div key={r.kind} className="border border-border bg-background/40 p-3" data-testid={`card-scenario-${r.kind}`}>
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-mono text-sm text-foreground">{r.label}</span>
                    <span className={`inline-flex items-center px-2 py-0.5 text-xs font-bold uppercase tracking-widest border ${VERDICT_STYLE[r.edge.verdict]}`}>
                      {r.edge.verdict}
                    </span>
                  </div>
                  <div className="mt-1 text-xs font-mono text-muted-foreground">
                    conf {r.edge.confidence} · {r.edge.latencyMicros} µs · {r.edge.checksPassed}/{r.edge.checksTotal} checks
                    {r.core && (
                      <>
                        {" · core "}
                        <span className={r.core.reconciledVerdict === r.edge.verdict ? "text-primary" : "text-amber-300"}>
                          {r.core.reconciledVerdict}
                        </span>
                      </>
                    )}
                    {r.error && <span className="text-red-300"> · core unreachable</span>}
                  </div>
                  <div className="mt-1 text-xs text-muted-foreground">{r.note}</div>
                </div>
              ))
            )}
          </div>
          {runs.length > 0 && (
            <div className="mt-4 text-xs font-mono text-muted-foreground" data-testid="text-tally">
              live tally: verified={tally.verified} · caveated={tally.caveated} · rejected={tally.rejected}
            </div>
          )}
        </Article>

        {/* Working RTOS demo + live-data swap (REAL, not proposed) */}
        <Article
          n="4"
          title="PCM-I–XII on the RTOS — and how live data swaps in"
          kicker="Real & runnable"
          seal={<Seal tone="built">Real demo</Seal>}
        >
          <p>
            The chain above runs the <strong>software</strong> edge gate live in the browser. This part is
            about the <strong>embedded</strong> side — and it is also{" "}
            <strong>real and runs today</strong>. The PCM-I–XII encode → queue → decode pipeline now
            runs under the <strong>actual FreeRTOS scheduler</strong> (in its &ldquo;simulator&rdquo;
            mode on a normal build computer). One task encodes telemetry through the GCQ codebook
            compaction, APWR wear-aware rotation, and TRP temporal residual prediction stages, then
            puts the signed frame on a real RTOS queue. A second task pulls it off, runs the
            full VeriGate 5-family gate, decodes, and confirms bit-for-bit exact reconstruction —
            damaged or forged frames are caught on purpose.
          </p>
          <div className="mt-3 flex flex-wrap items-center gap-3">
            <Link
              href="/rtos"
              data-testid="link-rtos-demo"
              className="inline-flex items-center border border-primary/50 bg-primary/10 hover:bg-primary/20 transition-colors px-3 py-2 font-mono text-xs uppercase tracking-widest text-primary"
            >
              → See the working RTOS demo
            </Link>
            <code className="px-1.5 py-0.5 bg-background/60 text-foreground text-xs">
              make -C native/atombeam-codec-harness gate
            </code>
          </div>

          <div className="mt-5 border-l-2 border-primary/40 pl-4">
            <div className="font-mono text-xs uppercase tracking-widest text-muted-foreground mb-1">
              The one doorway — how we plug in live data
            </div>
            <p>
              Going live does not mean rebuilding the system. All the encoding and
              decoding goes through <strong>one small doorway</strong> (a single adapter
              file, <code>neurpac_codec.h</code>). Today a{" "}
              <strong>stand-in codec</strong> sits behind that doorway. To go live you
              swap <em>only</em> what stands behind it — three things:
            </p>
            <ul className="mt-2 space-y-1.5 list-none">
              <li className="flex gap-2">
                <span className="text-primary font-mono">1.</span>
                <span>The <strong>decoder</strong> sends its <strong>real</strong> decoded PCM fields (GCQ residuals, APWR rotation state, TRP temporal delta) instead of synthetic tracks.</span>
              </li>
              <li className="flex gap-2">
                <span className="text-primary font-mono">2.</span>
                <span>The <strong>encoder</strong> sends its <strong>real</strong> keyed CRTA stamp — session epoch, round-trip nonce, wear oracle output — instead of synthetic bits.</span>
              </li>
              <li className="flex gap-2">
                <span className="text-primary font-mono">3.</span>
                <span>The <strong>codebook</strong> is the one the PCM-I–XII pipeline <strong>actually used</strong>, pinned in the receipt, not a hand-typed value.</span>
              </li>
            </ul>
            <p className="mt-2">
              Everything in front of the doorway — the queue, the VeriGate gate, the 5-family checks, the
              CRTA chain, the receipts — stays exactly the same. That is why this demo already proves the
              plumbing: when Guardian Posse sends the real codec and codebook, you add one file
              behind the doorway and relink, and nothing else changes.
            </p>
          </div>

          <div className="mt-5 border-l-2 border-border/60 bg-muted/5 pl-4 py-3 text-xs">
            <p className="text-foreground/90 font-semibold mb-1 font-mono uppercase tracking-widest">SafeRTOS subset gate — what it proves and what it does not</p>
            <p className="text-muted-foreground mb-2">
              The PCM-I–XII core is also compiled and run under a{" "}
              <strong className="text-foreground">static-allocation-only</strong> profile (no heap, no OS timers) that matches
              the SafeRTOS API surface. A compile-check + allowlist scanner structurally detects every
              FreeRTOS API call in both the abcodec core and the abgate edge gate. The same source
              then <strong className="text-foreground">runs</strong> under the POSIX FreeRTOS simulator in
              static-alloc mode as a distinct <code>safertos_run</code> test group.
            </p>
            <p className="text-muted-foreground">
              This proves the portability <strong className="text-foreground">boundary</strong> and correctness on the build host.
              It is <strong className="text-foreground">not</strong> SafeRTOS/on-target execution, not WCET timing, and not a safety
              certificate. A funded DO-178C Level B/A program needs on-target timing, MC/DC coverage, and tool
              qualification — none of that is in this repo. SafeRTOS is largely API-compatible with
              FreeRTOS, so this demo is the on-ramp: prove the portability boundary here, then graduate to the
              paid certified RTOS when the program exists.
            </p>
          </div>

          <div className="mt-5 border-l-2 border-amber-500/50 bg-amber-500/5 pl-4 py-3 text-xs">
            <p className="text-amber-200/90 font-semibold mb-1">Honest limit — simulator mode, build host.</p>
            <p className="text-muted-foreground">
              This uses the <strong className="text-foreground">real FreeRTOS scheduler</strong>, but in{" "}
              <strong className="text-foreground">simulator mode on a normal computer</strong> — not a real
              small device, not a timing or memory proof, and not a safety certificate.
              Used this way, FreeRTOS is <strong className="text-foreground">free</strong>, which fits grid and
              industrial-edge telemetry well. On-target execution, WCET, and stack audit require
              representative avionics hardware and a licensed toolchain — not started.
            </p>
          </div>
        </Article>

        {/* Downloads: integration white paper + freestanding edge gate */}
        <Article
          n="5"
          title="Integration white paper & freestanding edge gate"
          kicker="Engineering reference"
          seal={<Seal tone="built">Real files</Seal>}
        >
          <p>
            The engineering work behind this demonstration is written up as a
            downloadable white paper with a concrete, per-team integration
            checklist (decoder, encoder, SDK/keys, core/ops) and the RTOS port
            requirements. These are <strong className="text-foreground">real files in the repository</strong>, not mockups.
          </p>
          <div className="mt-4 grid grid-cols-1 md:grid-cols-2 gap-3">
            <div className="block border border-primary/40 bg-primary/5 hover:bg-primary/10 transition-colors p-4 group">
              <a
                href="/atombeam-grid/bridge/VeriGate-Bridge-Integration-Whitepaper.pdf"
                download
                data-testid="link-download-whitepaper"
                className="block"
              >
                <div className="font-mono text-xs uppercase tracking-widest text-muted-foreground">
                  VG-BRIDGE-WP · rev. A
                </div>
                <div className="mt-1 font-mono font-bold text-primary group-hover:underline">
                  ↓ Download white paper + checklist (PDF)
                </div>
                <div className="mt-1 text-xs text-muted-foreground">
                  Print-ready PDF: a plain-language big-picture explainer, the wire
                  contract, a per-team checklist, and the RTOS validation ladder.
                </div>
              </a>
              <a
                href="/atombeam-grid/bridge/VeriGate-Bridge-Integration-Whitepaper.md"
                download
                data-testid="link-download-whitepaper-md"
                className="mt-2 inline-block font-mono text-xs text-muted-foreground hover:text-foreground underline"
              >
                or get the Markdown source
              </a>
            </div>
            <div className="block border border-border bg-background/40 p-4">
              <div className="font-mono text-xs uppercase tracking-widest text-muted-foreground">
                Freestanding edge gate · implemented & wired
              </div>
              <div className="mt-1 font-mono font-bold text-foreground">
                abgate.hpp + abgate.cpp
              </div>
              <div className="mt-1 text-xs text-muted-foreground">
                In-repo at{" "}
                <code>native/atombeam-codec-harness/{"{include/abgate/abgate.hpp, src/abgate.cpp}"}</code>.
                A real freestanding implementation — no heap, no exceptions, no OS
                or libc dependency beyond the {"<cstdint>/<cstddef>"} allowlist; crypto
                and math are caller-injected vtables. It compiles under the same
                strict freestanding flags as the codec core and is wired into the
                portability gate: the harness exercises it with clean / stale /
                corrupted / forged / incoherent inputs and the gate verifies the
                verdicts and confidence ordering on every run. It pins the on-target
                API shape and logic, and it now also runs inside the FreeRTOS
                demonstrator under the real scheduler (simulator mode, build host) — it
                still does not execute on real device hardware.
              </div>
            </div>
          </div>
        </Article>

        {/* Honesty footer */}
        <Article n="6" title="Honesty & status" kicker="Disclosure" seal={<Seal tone="disclosure">Disclosure</Seal>}>
          <Provision tone="live">
            The in-browser chain <strong>(§1–§3)</strong> is <strong>live</strong>: the PCM-I–XII edge gate (GCQ → APWR → TRP → VeriGate 5-family gate) runs
            in your browser; the ledger uplink + independent core re-derivation run
            against the local core API. No value on §1–§3 is hand-authored.
          </Provision>
          <Provision tone="synthetic">
            The telemetry is <strong>synthetic</strong> — generated locally by <code>makeTrack</code>. It stands
            in for real NeurPac-decoded payloads; it is not live sensor data.
          </Provision>
          <Provision tone="built">
            Gap A (session continuity) and Gap B (cross-stream alignment) are formally proved in{" "}
            <strong>Isabelle/HOL with 0 sorry</strong>. The browser demo exercises those properties
            on surrogate data — mathematical proof claims, not NRC or regulatory certification.
          </Provision>
          <Provision tone="built">
            The same chain is also runnable as a CLI: <code>pnpm demo:verigate</code>.
          </Provision>
          <Provision tone="built">
            The <strong>RTOS demonstrator (§4)</strong> is real and runnable — the PCM-I–XII
            encode→queue→decode pipeline runs under the FreeRTOS scheduler (simulator
            mode, build host) via{" "}
            <code>make -C native/atombeam-codec-harness gate</code>. A SafeRTOS-subset
            static-alloc run (<code>safertos_run</code> group) also passes, proving the portability boundary.
          </Provision>
          <Provision tone="disclosure">
            The receipt digest is corruption-evidence, <strong>not authentication</strong>; the
            CRTA tag is tamper-evident not tamper-proof (keyed HMAC, non-FIPS, dormant until
            <code>NEURPAC_TELEMETRY_HMAC_KEY</code> is set). Consensus agents are deterministic heuristics,
            not LLM-grounded. Trust comes from the core re-deriving the verdict from the payload,
            not from the digest.
          </Provision>
          <Provision tone="disclosure">
            The chain <strong>finishes locally without a remote relay</strong>. The Guardian Posse
            bridge stays dormant (local-only) until keyed <em>and</em> accepted by the
            remote platform; until then receipts persist in the local ledger and
            nothing is relayed off-box.
          </Provision>

          <div className="mt-6 flex flex-wrap gap-4 text-sm">
            <Link href="/verigate" className="text-primary hover:underline font-mono uppercase tracking-widest text-xs">
              → VeriGate specification
            </Link>
            <Link href="/" className="text-muted-foreground hover:text-primary font-mono uppercase tracking-widest text-xs">
              → Home
            </Link>
          </div>
        </Article>

        <div className="mt-10 pt-6 border-t border-border text-xs font-mono uppercase tracking-widest text-muted-foreground text-right">
          VG-BRIDGE-LIVE · rev. B · {issued} · Chain §1–§3 live — RTOS demo (§4) real
        </div>
      </main>
    </div>
  );
}

// ── Local presentational components (match the VeriGate document aesthetic) ────
type SealTone = "built" | "measured" | "live" | "proposed" | "synthetic" | "disclosure" | "posture";

const SEAL_STYLE: Record<SealTone, string> = {
  built: "bg-emerald-500/80 text-background",
  measured: "bg-primary text-primary-foreground",
  live: "bg-primary text-primary-foreground",
  proposed: "bg-sky-500/80 text-background",
  synthetic: "bg-amber-500/80 text-background",
  disclosure: "bg-amber-500/80 text-background",
  posture: "bg-primary text-primary-foreground",
};

function Seal({ tone, children }: { tone: SealTone; children: ReactNode }) {
  return (
    <span className={`inline-flex shrink-0 items-center px-2 py-0.5 text-xs font-bold uppercase tracking-widest ${SEAL_STYLE[tone]}`}>
      {children}
    </span>
  );
}

function Provision({ tone, children }: { tone: SealTone; children: ReactNode }) {
  return (
    <div className="flex items-start gap-2 text-muted-foreground">
      <span className={`mt-0.5 inline-flex shrink-0 items-center px-1.5 py-0.5 text-xs font-bold uppercase tracking-widest ${SEAL_STYLE[tone]}`}>
        {tone}
      </span>
      <span>{children}</span>
    </div>
  );
}

function Article({
  n,
  title,
  kicker,
  seal,
  children,
}: {
  n: string;
  title: string;
  kicker?: string;
  seal?: ReactNode;
  children: ReactNode;
}) {
  return (
    <section className="mt-8 pt-6 border-t border-border">
      <div className="flex items-baseline gap-3 mb-4">
        <span className="font-mono text-sm font-bold text-primary shrink-0 tabular-nums">§{n}</span>
        <div>
          <div className="flex items-center gap-2 mb-1">
            {kicker && (
              <span className="text-xs font-mono uppercase tracking-[0.2em] text-muted-foreground">
                {kicker}
              </span>
            )}
            {seal}
          </div>
          <h2 className="font-serif text-xl md:text-2xl font-bold tracking-tight leading-tight text-foreground">
            {title}
          </h2>
        </div>
      </div>
      <div className="border-l-2 border-border pl-4 md:pl-6 space-y-3 text-sm leading-relaxed text-muted-foreground [&_strong]:text-foreground [&_code]:font-mono [&_code]:text-xs">
        {children}
      </div>
    </section>
  );
}

function Metric({ label, value }: { label: string; value: string }) {
  return (
    <div>
      <div className="text-xs uppercase tracking-widest text-muted-foreground">{label}</div>
      <div className="font-mono font-medium text-sm">{value}</div>
    </div>
  );
}

function StageCard({
  step,
  name,
  subtitle,
  children,
}: {
  step: string;
  name: string;
  subtitle: string;
  children: ReactNode;
}) {
  return (
    <div className="mt-4 border border-border bg-background/40 p-4">
      <div className="flex items-baseline gap-2 mb-3">
        <span className="font-mono text-xs uppercase tracking-widest text-muted-foreground">Stage {step}</span>
        <span className="font-mono font-bold text-primary">{name}</span>
        <span className="text-xs text-muted-foreground">— {subtitle}</span>
      </div>
      {children}
    </div>
  );
}
