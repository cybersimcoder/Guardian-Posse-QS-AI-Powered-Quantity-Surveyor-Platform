import type { InferenceExecutionTrace } from "@workspace/api-client-react";

/** Observed execution metadata only; raw prompts, replies and credentials stay out. */
export function InferenceExecutionDetails({ trace }: { trace: InferenceExecutionTrace }) {
  const reported = (value: unknown) => value === null || value === undefined ? "Not reported" : String(value);
  return <details className="rounded border border-border p-3 text-sm text-foreground">
    <summary className="cursor-pointer font-semibold">Inference execution details · {trace.runId.slice(0, 8)}</summary>
    <dl className="mt-3 grid grid-cols-1 gap-2 sm:grid-cols-2">
      {[
        ["Run ID", trace.runId], ["Workflow", trace.workflow], ["Provider", trace.provider],
        ["Requested model", trace.requestedModel], ["Returned model", trace.resolvedModel],
        ["Provider response ID", trace.providerResponseId], ["Provider request ID", trace.providerRequestId],
        ["Provider timestamp (UTC)", trace.providerCreatedAt],
        ["Started (UTC)", trace.startedAt], ["Completed (UTC)", trace.completedAt],
        ["Duration", `${trace.durationMs} ms`], ["Attempt", trace.attempt],
        ["Provider invoked", trace.providerInvoked ? "Yes" : "No"],
        ["Input / output bytes", `${trace.inputBytes} / ${trace.outputBytes}`],
        ["Input tokens", trace.inputTokens], ["Output tokens", trace.outputTokens],
        ["Total tokens", trace.totalTokens], ["Reasoning token count", trace.reasoningTokens],
        ["Cached input tokens", trace.cachedTokens], ["Finish reason", trace.finishReason],
        ["HTTP status", trace.httpStatus], ["Failure category", trace.errorCategory ?? "None recorded"],
        ["Calculator", trace.toolId], ["Input SHA-256", trace.inputHash],
        ["Output SHA-256", trace.outputHash], ["Approved context SHA-256", trace.contextHash],
      ].map(([label, value]) => <div key={String(label)} className="min-w-0">
        <dt className="text-xs text-muted-foreground">{label}</dt>
        <dd className="break-all font-mono text-xs">{reported(value)}</dd>
      </div>)}
    </dl>
    <p className="mt-3 text-xs">Non-CUI cloud approval: {trace.approvedNonCui ? "Recorded" : "Not recorded"}</p>
    <p className="mt-2 text-xs font-semibold">Generation and transport settings</p>
    <pre className="mt-1 overflow-auto whitespace-pre-wrap break-all rounded bg-muted p-2 text-xs text-foreground">{trace.parametersJson}</pre>
  </details>;
}
