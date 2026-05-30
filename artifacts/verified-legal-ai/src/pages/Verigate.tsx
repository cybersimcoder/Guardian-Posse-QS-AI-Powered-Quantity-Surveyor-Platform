import { useState } from "react";
import { Link } from "wouter";
import {
  makeTrack,
  verifyPayload,
  SCENARIOS,
  type ScenarioKind,
} from "@workspace/verigate-edge";
import {
  verifyReceiptDigest,
  type AttestationReceipt,
  type DeepCheckResult,
  type PayloadEnvelope,
  type UplinkMessage,
  type UplinkReason,
  type Verdict,
} from "@workspace/verigate-contract";
import { API_BASE } from "@/lib/api";

const SCENARIO_LABELS: Record<ScenarioKind, { title: string; blurb: string }> = {
  clean: {
    title: "Clean track",
    blurb: "Valid Link 16-class track, current codebook. Expected: VERIFIED.",
  },
  drifted: {
    title: "Codebook drift",
    blurb: "Unknown codebook version. Expected: CAVEATED (soft).",
  },
  corrupted: {
    title: "Silent corruption",
    blurb: "Field mutated after checksum. Expected: REJECTED (hard).",
  },
  injected: {
    title: "Codeword injection",
    blurb: "Physically impossible value. Expected: REJECTED (hard).",
  },
};

const VERDICT_STYLE: Record<Verdict, string> = {
  verified: "bg-emerald-50 text-emerald-700 border-emerald-200",
  caveated: "bg-amber-50 text-amber-700 border-amber-200",
  rejected: "bg-red-50 text-red-700 border-red-200",
};

interface Row {
  scenario: ScenarioKind;
  payload: PayloadEnvelope;
  receipt: AttestationReceipt;
  digestValid: boolean;
  deep?: DeepCheckResult | { error: string } | "loading";
}

function reasonFor(verdict: Verdict): UplinkReason {
  if (verdict === "rejected") return "rejected";
  if (verdict === "caveated") return "flagged";
  return "sampled";
}

export default function Verigate() {
  const [rows, setRows] = useState<Row[]>([]);

  function runAll() {
    const next: Row[] = SCENARIOS.map((scenario) => {
      const payload = makeTrack(scenario);
      const { receipt } = verifyPayload(payload);
      return {
        scenario,
        payload,
        receipt,
        digestValid: verifyReceiptDigest(receipt),
      };
    });
    setRows(next);
  }

  function runOne(scenario: ScenarioKind) {
    const payload = makeTrack(scenario);
    const { receipt } = verifyPayload(payload);
    const row: Row = {
      scenario,
      payload,
      receipt,
      digestValid: verifyReceiptDigest(receipt),
    };
    setRows((prev) => [row, ...prev].slice(0, 12));
  }

  async function deepCheck(idx: number) {
    setRows((prev) =>
      prev.map((r, i) => (i === idx ? { ...r, deep: "loading" } : r)),
    );
    const row = rows[idx];
    const msg: UplinkMessage = {
      receipt: row.receipt,
      reason: reasonFor(row.receipt.verdict),
      payload: row.payload,
    };
    try {
      const res = await fetch(`${API_BASE}verigate/deep-check`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(msg),
      });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const data: DeepCheckResult = await res.json();
      setRows((prev) =>
        prev.map((r, i) => (i === idx ? { ...r, deep: data } : r)),
      );
    } catch (e) {
      setRows((prev) =>
        prev.map((r, i) =>
          i === idx ? { ...r, deep: { error: (e as Error).message } } : r,
        ),
      );
    }
  }

  return (
    <div className="min-h-[100dvh] bg-background text-foreground">
      <header className="sticky top-0 z-50 w-full border-b border-border/40 bg-background/95 backdrop-blur">
        <div className="container mx-auto px-4 md:px-8 h-16 flex items-center justify-between">
          <Link href="/" className="flex items-center gap-2.5">
            <div className="w-4 h-4 bg-primary rounded-sm" />
            <span className="font-serif font-semibold text-lg tracking-tight">
              verigate
            </span>
          </Link>
          <nav className="text-sm text-muted-foreground">
            <Link href="/" className="hover:text-foreground transition-colors">
              ← Verified Legal AI
            </Link>
          </nav>
        </div>
      </header>

      <main className="container mx-auto px-4 md:px-8 py-10 max-w-5xl">
        <div className="mb-8">
          <p className="text-xs font-medium tracking-wide text-primary uppercase mb-2">
            DARPA DSO · Leap C prototype
          </p>
          <h1 className="font-serif text-3xl md:text-4xl font-semibold tracking-tight mb-3">
            Edge verification gate for NeurPac-decoded autonomy data
          </h1>
          <p className="text-muted-foreground leading-relaxed max-w-3xl">
            A two-tier gate. The <strong>edge tier</strong> runs in your browser
            here — deterministic, dependency-light, sub-millisecond — and renders
            a digest-stamped attestation receipt. Flagged or rejected receipts are
            uplinked to the deferred <strong>core tier</strong> (multi-agent
            consensus + deterministic reconciliation) running in the API server.
          </p>
          <div className="mt-4 rounded-md border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-800">
            <strong>Honesty note.</strong> Telemetry is{" "}
            <strong>synthetic</strong>. The edge checks are real and run locally.
            The core does <strong>not</strong> trust the receipt — it{" "}
            <strong>re-derives the verdict from the payload</strong>, so a forged
            receipt is caught. The receipt digest is a non-keyed checksum
            (tamper-evidence, <strong>not</strong> authentication); per-node
            signing is future work. The core "agents" are{" "}
            <strong>deterministic heuristics</strong>, not LLM-grounded;
            calibration is an honest pass-through. Latency is a measured target
            on this host, not a fielded guarantee.
          </div>

          <div className="mt-4 rounded-md border border-indigo-200 bg-indigo-50 px-4 py-3 text-sm text-indigo-900">
            <div className="flex items-center gap-2 mb-1">
              <span className="inline-flex items-center rounded-full bg-indigo-600 text-white px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wider">
                Proposed
              </span>
              <strong>
                Codeword Round-Trip Attestation (CRTA) — Guardian Posse, LLC
              </strong>
            </div>
            <p className="leading-relaxed">
              <strong>The gap.</strong> Today the gate verifies the{" "}
              <em>decoded payload</em> — codebook id/version, schema, value
              range, decode-size drift, and an optional self-checksum. It does{" "}
              <strong>not</strong> yet prove that the codebook{" "}
              <strong>codeword</strong> the decoder consumed is bit-identical to
              the codeword the <strong>encoder</strong> emitted. A drifted or
              substituted codebook can decode to a structurally valid payload
              that silently differs from the source and passes every current
              check.
            </p>
            <p className="leading-relaxed mt-2">
              <strong>The proposal.</strong> The encoder stamps each codeword
              block with a compact <em>keyed</em> tag over (codebook id,
              version, codeword bits, sequence). At the{" "}
              <strong>decode window</strong> — in real time, not against an
              at-rest document — verigate's multi-agent layer recomputes the tag
              from the codeword the decoder <em>actually</em> consumed and
              reaches consensus that encoder-tag == decoder-recomputed-tag. Any
              mismatch is <strong>rejected at the decode boundary</strong> before
              the payload is acted on. This becomes a sixth check:{" "}
              <code className="font-mono">codeword.roundtrip</code>.
            </p>
            <p className="leading-relaxed mt-2">
              <strong>Honest scope.</strong> CRTA requires encoder-side
              cooperation to emit the tag and a shared key (true authentication,
              unlike today's non-keyed digest). It is a{" "}
              <strong>proposal</strong> here, <strong>not built</strong>.
              Adjacent gaps it pairs with: per-node receipt signing, a signed
              codebook manifest (refuse unknown/unsigned codebook hashes), and a
              per-stream sequence/nonce window to defeat replay and reordering.
            </p>
          </div>
        </div>

        <div className="flex flex-wrap gap-3 mb-8">
          <button
            type="button"
            onClick={runAll}
            className="inline-flex items-center rounded-md bg-primary text-primary-foreground text-sm font-medium h-9 px-4 hover:bg-primary/90 transition-colors"
            data-testid="button-run-all"
          >
            Run all scenarios
          </button>
          {SCENARIOS.map((s) => (
            <button
              key={s}
              type="button"
              onClick={() => runOne(s)}
              className="inline-flex items-center rounded-md border border-border text-sm font-medium h-9 px-4 hover:bg-muted transition-colors"
              data-testid={`button-run-${s}`}
            >
              {SCENARIO_LABELS[s].title}
            </button>
          ))}
        </div>

        {rows.length === 0 && (
          <div className="rounded-lg border border-dashed border-border p-10 text-center text-muted-foreground">
            Run a scenario to push synthetic telemetry through the edge gate.
          </div>
        )}

        <div className="space-y-4">
          {rows.map((row, idx) => {
            const r = row.receipt;
            const failed = r.checksRun.filter((c) => !c.passed);
            return (
              <div
                key={`${r.receiptId}-${idx}`}
                className="rounded-lg border border-border bg-card p-5"
                data-testid={`row-receipt-${idx}`}
              >
                <div className="flex flex-wrap items-start justify-between gap-3 mb-3">
                  <div>
                    <div className="font-medium">
                      {SCENARIO_LABELS[row.scenario].title}
                    </div>
                    <div className="text-xs text-muted-foreground">
                      {SCENARIO_LABELS[row.scenario].blurb}
                    </div>
                  </div>
                  <span
                    className={`inline-flex items-center rounded-full border px-3 py-1 text-xs font-semibold uppercase tracking-wide ${VERDICT_STYLE[r.verdict]}`}
                    data-testid={`badge-verdict-${idx}`}
                  >
                    {r.verdict}
                  </span>
                </div>

                <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-sm mb-3">
                  <Metric label="Confidence" value={`${r.confidence}`} />
                  <Metric label="Edge latency" value={`${r.latencyMicros} µs`} />
                  <Metric
                    label="Digest"
                    value={row.digestValid ? "intact" : "TAMPERED"}
                  />
                  <Metric label="Checks" value={`${r.checksRun.length}`} />
                </div>

                {failed.length > 0 && (
                  <ul className="mb-3 space-y-1 text-xs">
                    {failed.map((c) => (
                      <li key={c.checkId} className="text-muted-foreground">
                        <span
                          className={`font-mono ${c.severity === "hard" ? "text-red-600" : "text-amber-600"}`}
                        >
                          [{c.severity}] {c.checkId}
                        </span>{" "}
                        — {c.detail}
                      </li>
                    ))}
                  </ul>
                )}

                <div className="flex items-center gap-2 text-xs text-muted-foreground">
                  <code className="font-mono">
                    hash {r.inputHash.slice(0, 16)}… · digest{" "}
                    {r.digest.slice(0, 16)}…
                  </code>
                </div>

                <div className="mt-4 border-t border-border pt-4">
                  <button
                    type="button"
                    onClick={() => deepCheck(idx)}
                    disabled={row.deep === "loading"}
                    className="inline-flex items-center rounded-md border border-border text-xs font-medium h-8 px-3 hover:bg-muted transition-colors disabled:opacity-50"
                    data-testid={`button-deepcheck-${idx}`}
                  >
                    {row.deep === "loading"
                      ? "Running core consensus…"
                      : `Uplink to core (${reasonFor(r.verdict)})`}
                  </button>

                  {row.deep && row.deep !== "loading" && (
                    <DeepPanel deep={row.deep} />
                  )}
                </div>
              </div>
            );
          })}
        </div>
      </main>
    </div>
  );
}

function Metric({ label, value }: { label: string; value: string }) {
  return (
    <div>
      <div className="text-[11px] uppercase tracking-wide text-muted-foreground">
        {label}
      </div>
      <div className="font-mono font-medium">{value}</div>
    </div>
  );
}

function DeepPanel({
  deep,
}: {
  deep: DeepCheckResult | { error: string };
}) {
  if ("error" in deep) {
    return (
      <div className="mt-3 rounded-md border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700">
        Core deep-check failed: {deep.error}
      </div>
    );
  }
  return (
    <div className="mt-3 rounded-md border border-border bg-muted/40 p-3">
      <div className="flex flex-wrap items-center gap-4 text-xs mb-3">
        <span>
          <span className="text-muted-foreground">Reconciled:</span>{" "}
          <strong className="uppercase">{deep.reconciledVerdict}</strong>
        </span>
        <span>
          <span className="text-muted-foreground">Calibrated conf:</span>{" "}
          <strong>{deep.calibratedConfidence}</strong>
        </span>
        <span>
          <span className="text-muted-foreground">Replay stable:</span>{" "}
          <strong>{deep.stable ? "yes" : "no"}</strong>
        </span>
      </div>
      <div className="space-y-2">
        {deep.agents.map((a) => (
          <div key={a.agentId} className="text-xs">
            <span
              className={`font-mono ${a.passed ? "text-emerald-600" : "text-red-600"}`}
            >
              {a.passed ? "✓" : "✗"} {a.agentId}
            </span>{" "}
            <span className="text-muted-foreground">({a.confidence}) </span>
            <span>{a.rationale}</span>
          </div>
        ))}
      </div>
      {deep.notes && (
        <p className="mt-3 text-[11px] italic text-muted-foreground">
          {deep.notes}
        </p>
      )}
    </div>
  );
}
