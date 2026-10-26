import { z } from "zod";
import { councilBridgesSchema } from "./governed-connections";

const count = z.number().int().nonnegative().safe();
const text = z.string();
const nullableText = text.nullable();
const id = z.number().int().positive();
const decision = z.object({
  id, agent_id: text, verdict: text, council_epoch: nullableText, layers_affected: z.array(text),
  ai_confidence: z.number().finite(), sta_signal_id: id.nullable(), scm_change_id: id.nullable(),
  fcc_command_id: nullableText, crta_hash: text, dispatched_at: nullableText, created_at: text,
});
export const councilSources = {
  bridges: { path: "/gpcr/bridge-status", schema: councilBridgesSchema },
  correlate: { path: "/gpcr/correlate", schema: z.object({
    gov_decisions_7d: z.array(z.object({ verdict: text, n: count })),
    sta_gov_signals_7d: count, svc_open_vulns: count, scm_pending_changes: count,
  }) },
  decisions: { path: "/gpcr/decisions", schema: z.object({ decisions: z.array(decision).max(10000) }) },
  feedback: { path: "/gpcr/feedback", schema: z.object({ feedback: z.array(z.object({
    id, decision_id: id, source_layer: text, outcome: text, agent_id: text,
    verdict: text, crta_hash: text, recorded_at: text,
  })).max(10000) }) },
  pending: { path: "/scm/change-orders?status=pending", schema: z.object({ change_orders: z.array(z.object({
    id, node_id: text, change_summary: text, requested_by: text, status: text, requested_at: text,
  })).max(10000) }) },
  audit: { path: "/gpcr/audit", schema: z.object({ audit: z.array(z.object({
    id, action: text, actor: text, decision_id: id.nullable(), hmac: text, created_at: text,
  })).max(10000) }) },
};

export function councilApiUrl(base: string, path: string): string {
  return `${base.replace(/\/+$/, "")}/api${path}`;
}

export async function councilResponse(response: Response): Promise<unknown> {
  if (!response.ok) throw Error(`Request not confirmed (HTTP ${response.status})`);
  if (!(response.headers.get("content-type") ?? "").includes("application/json")) {
    throw Error("API returned a page instead of council data");
  }
  const reader = response.body?.getReader();
  if (!reader) throw Error("Council response body unavailable");
  const chunks: Uint8Array[] = [];
  let size = 0;
  try {
    while (true) {
      const part = await reader.read();
      if (part.done) break;
      size += part.value.byteLength;
      if (size > 4 * 1024 * 1024) {
        await reader.cancel();
        throw Error("Council response exceeds 4 MiB");
      }
      chunks.push(part.value);
    }
  } finally { reader.releaseLock(); }
  const bytes = new Uint8Array(size);
  let offset = 0;
  for (const chunk of chunks) { bytes.set(chunk, offset); offset += chunk.byteLength; }
  const body = JSON.parse(new TextDecoder().decode(bytes)) as unknown;
  if (body && typeof body === "object" && "error" in body && body.error != null) {
    throw Error("API returned an error; no successful outcome confirmed");
  }
  return body;
}
