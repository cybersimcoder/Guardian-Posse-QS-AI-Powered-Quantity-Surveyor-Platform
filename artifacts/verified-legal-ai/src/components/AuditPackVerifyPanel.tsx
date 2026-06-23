import { useState } from "react";
import {
  Upload,
  ShieldCheck,
  ShieldX,
  CheckCircle2,
  XCircle,
  AlertTriangle,
  Link2,
} from "lucide-react";
import {
  isAuditPack,
  isSingleBundleEnvelope,
  packEnvelopeContractError,
  verifyAuditPack,
  SINGLE_BUNDLE_IN_PACK_PANEL_REASON,
  type AuditPack,
  type AuditPackVerifyReport,
} from "@/lib/bundleVerify";

type PanelState =
  | { kind: "idle" }
  | { kind: "refused"; fileName: string; reason: string }
  | { kind: "wrong-shape"; fileName: string; reason: string }
  | { kind: "verified"; fileName: string; report: AuditPackVerifyReport };

/**
 * In-app re-verification of a downloaded multi-run AUDIT PACK (`{ scheme, runs }`).
 *
 * Mirrors the standalone public/verify-bundle.html experience inside the product:
 * a user who re-opens a pack they downloaded sees the SAME refusal reason for a
 * structurally damaged pack instead of a vacuous "verified". The contract gate
 * (packEnvelopeContractError) runs FIRST — on a non-null reason the pack is
 * refused and no verification is attempted. A clean pack runs through
 * verifyAuditPack() and the per-run + chain-walk contiguity verdict is shown.
 *
 * All checks run in the browser with the same dependency-free SHA-256 the server
 * uses; no network calls are made to reach the verdict.
 */
export default function AuditPackVerifyPanel() {
  const [state, setState] = useState<PanelState>({ kind: "idle" });
  const [dragOver, setDragOver] = useState(false);

  function handleFile(file: File) {
    const reader = new FileReader();
    reader.onload = () => {
      let payload: unknown;
      try {
        payload = JSON.parse(String(reader.result));
      } catch {
        setState({
          kind: "refused",
          fileName: file.name,
          reason:
            "Could not read this file as JSON. Open the audit-pack .json you downloaded (it is the file inside the .zip, not the .zip itself).",
        });
        return;
      }

      // Route a SINGLE-bundle export to a precise message. It is not damaged —
      // just the wrong shape for this (multi-run) panel — so we mirror the
      // static verifier's routing instead of showing the misleading generic
      // "missing the `runs` array" refusal. Only applies when the file is NOT a
      // pack but IS a recognizable single-bundle envelope; a truly
      // unrecognizable file still falls through to the pack contract gate.
      if (!isAuditPack(payload) && isSingleBundleEnvelope(payload)) {
        setState({
          kind: "wrong-shape",
          fileName: file.name,
          reason: SINGLE_BUNDLE_IN_PACK_PANEL_REASON,
        });
        return;
      }

      // Contract gate FIRST — a damaged pack is refused with a clear reason
      // (same wording as the offline verifier) and no verification is attempted.
      const reason = packEnvelopeContractError(payload);
      if (reason) {
        setState({ kind: "refused", fileName: file.name, reason });
        return;
      }

      const report = verifyAuditPack(payload as AuditPack);
      setState({ kind: "verified", fileName: file.name, report });
    };
    reader.onerror = () =>
      setState({
        kind: "refused",
        fileName: file.name,
        reason: "Could not read this file.",
      });
    reader.readAsText(file);
  }

  return (
    <section
      className="mb-8 rounded-xl border border-border bg-card p-5"
      data-testid="audit-pack-verify-panel"
    >
      <div className="flex items-start gap-2.5 mb-3">
        <ShieldCheck className="w-5 h-5 mt-0.5 shrink-0 text-primary" />
        <div className="min-w-0">
          <h2 className="font-serif text-lg text-foreground">Re-verify a downloaded audit pack</h2>
          <p className="text-sm text-muted-foreground mt-0.5 leading-relaxed max-w-2xl">
            Open an audit-pack <code className="font-mono text-xs">.json</code> you downloaded and
            re-check it here — entirely in your browser, no server calls. A structurally damaged pack
            is <strong className="text-foreground">refused with a reason</strong> instead of quietly
            passing; a clean pack shows the per-run and chain-walk verdict.
          </p>
        </div>
      </div>

      <label
        className={`flex flex-col items-center justify-center gap-2 rounded-lg border border-dashed px-4 py-6 text-center cursor-pointer transition-colors ${
          dragOver
            ? "border-primary bg-primary/5"
            : "border-border hover:border-primary/40 hover:bg-muted/30"
        }`}
        data-testid="audit-pack-dropzone"
        onDragEnter={(e) => {
          e.preventDefault();
          setDragOver(true);
        }}
        onDragOver={(e) => {
          e.preventDefault();
          setDragOver(true);
        }}
        onDragLeave={(e) => {
          e.preventDefault();
          setDragOver(false);
        }}
        onDrop={(e) => {
          e.preventDefault();
          setDragOver(false);
          const f = e.dataTransfer?.files?.[0];
          if (f) handleFile(f);
        }}
      >
        <Upload className="w-5 h-5 text-muted-foreground" />
        <span className="text-sm text-foreground font-medium">
          Drop an audit-pack <code className="font-mono text-xs">.json</code> or click to choose
        </span>
        <span className="text-xs text-muted-foreground">
          The file exported above (inside the <code className="font-mono">.zip</code>).
        </span>
        <input
          type="file"
          accept="application/json,.json"
          className="hidden"
          data-testid="input-audit-pack-file"
          onChange={(e) => {
            const f = e.target.files?.[0];
            if (f) handleFile(f);
            e.target.value = "";
          }}
        />
      </label>

      {state.kind === "refused" && (
        <div
          className="mt-4 rounded-lg border border-red-200 bg-red-50 p-4"
          data-testid="audit-pack-verify-refused"
        >
          <div className="flex items-start gap-2.5">
            <ShieldX className="w-5 h-5 mt-0.5 shrink-0 text-red-600" />
            <div className="min-w-0">
              <p className="text-sm font-semibold text-red-700">
                Refused — this audit pack is damaged
              </p>
              <p className="text-xs text-muted-foreground mt-0.5">
                <span className="font-mono">{state.fileName}</span> — no verification was attempted.
              </p>
              <p className="text-sm text-red-700 mt-2 leading-relaxed" data-testid="audit-pack-refusal-reason">
                {state.reason}
              </p>
            </div>
          </div>
        </div>
      )}

      {state.kind === "wrong-shape" && (
        <div
          className="mt-4 rounded-lg border border-amber-200 bg-amber-50 p-4"
          data-testid="audit-pack-wrong-shape"
        >
          <div className="flex items-start gap-2.5">
            <AlertTriangle className="w-5 h-5 mt-0.5 shrink-0 text-amber-600" />
            <div className="min-w-0">
              <p className="text-sm font-semibold text-amber-700">
                This is a single bundle, not an audit pack
              </p>
              <p className="text-xs text-muted-foreground mt-0.5">
                <span className="font-mono">{state.fileName}</span> — the file is valid; it is just
                the wrong shape for this panel.
              </p>
              <p
                className="text-sm text-amber-800 mt-2 leading-relaxed"
                data-testid="audit-pack-wrong-shape-reason"
              >
                {state.reason}
              </p>
            </div>
          </div>
        </div>
      )}

      {state.kind === "verified" && (
        <AuditPackReport fileName={state.fileName} report={state.report} />
      )}
    </section>
  );
}

function AuditPackReport({
  fileName,
  report,
}: {
  fileName: string;
  report: AuditPackVerifyReport;
}) {
  const { ok, runReports, linkChecks, contiguous } = report;
  return (
    <div className="mt-4 space-y-4" data-testid="audit-pack-verify-report">
      <div
        className={`rounded-lg border p-4 ${
          ok ? "border-emerald-200 bg-emerald-50" : "border-red-200 bg-red-50"
        }`}
      >
        <div className="flex items-start gap-2.5">
          {ok ? (
            <ShieldCheck className="w-5 h-5 mt-0.5 shrink-0 text-emerald-600" />
          ) : (
            <ShieldX className="w-5 h-5 mt-0.5 shrink-0 text-red-600" />
          )}
          <div className="min-w-0">
            <p
              className={`text-sm font-semibold ${ok ? "text-emerald-700" : "text-red-700"}`}
              data-testid="audit-pack-verdict"
            >
              {ok ? "Audit pack verified offline" : "Audit pack verification failed"}
            </p>
            <p className="text-xs text-muted-foreground mt-0.5">
              <span className="font-mono">{fileName}</span> — {runReports.length} run
              {runReports.length === 1 ? "" : "s"} · chain walk{" "}
              {contiguous ? "contiguous" : "NOT contiguous"} · no server calls.
            </p>
          </div>
        </div>
      </div>

      <div className="rounded-lg border border-border bg-background p-4">
        <p className="text-[10px] font-mono uppercase tracking-wide text-muted-foreground mb-2">
          Per-run bundles
        </p>
        <div className="space-y-2">
          {runReports.map((r, i) => {
            const tag = r.runId ? r.runId.slice(0, 8) : `run ${i}`;
            const failed = r.report.checks.filter((c) => !c.ok);
            return (
              <div
                key={`${r.runId ?? i}`}
                className="flex items-start gap-2"
                data-testid={`audit-pack-run-${i}`}
              >
                {r.report.ok ? (
                  <CheckCircle2 className="w-4 h-4 mt-0.5 shrink-0 text-emerald-600" />
                ) : (
                  <XCircle className="w-4 h-4 mt-0.5 shrink-0 text-red-600" />
                )}
                <div className="min-w-0">
                  <p className="text-sm text-foreground">
                    <span className="font-mono text-xs">[{tag}]</span>{" "}
                    {r.source ?? "run"}
                  </p>
                  {failed.length > 0 && (
                    <p className="text-xs text-red-700 mt-0.5">
                      {failed.map((c) => `${c.label} — ${c.detail}`).join("; ")}
                    </p>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      </div>

      <div className="rounded-lg border border-border bg-background p-4">
        <div className="flex items-center gap-1.5 mb-2">
          <Link2 className="w-3.5 h-3.5 text-muted-foreground" />
          <p className="text-[10px] font-mono uppercase tracking-wide text-muted-foreground">
            Chain walk (run-sequence contiguity)
          </p>
        </div>
        <div className="space-y-2">
          {linkChecks.length === 0 && (
            <p className="text-xs text-muted-foreground">No runs to chain-walk.</p>
          )}
          {linkChecks.map((c) => (
            <div
              key={c.index}
              className="flex items-start gap-2"
              data-testid={`audit-pack-link-${c.index}`}
            >
              {c.ok ? (
                <CheckCircle2 className="w-4 h-4 mt-0.5 shrink-0 text-emerald-600" />
              ) : (
                <AlertTriangle className="w-4 h-4 mt-0.5 shrink-0 text-amber-600" />
              )}
              <div className="min-w-0">
                <p className="text-sm text-foreground">Run {c.index}</p>
                <p className="text-xs text-muted-foreground mt-0.5">{c.detail}</p>
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
