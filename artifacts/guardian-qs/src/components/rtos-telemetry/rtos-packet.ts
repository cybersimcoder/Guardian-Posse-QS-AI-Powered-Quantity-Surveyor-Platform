import type { RtosTelemetryRun } from "@workspace/api-client-react";
import { getApiBase } from "@/lib/api";

export const RUN_SCHEMA = "gp.rtos-telemetry.run.v1";
export const RECEIPT_SCHEMA = "gp.rtos-telemetry.receipt.v1";
export const STORAGE_KEY = "gp.rtos-telemetry.last-run.v1";

type Obj = Record<string, unknown>;
export const isObj = (v: unknown): v is Obj => !!v && typeof v === "object" && !Array.isArray(v);

export function parsePayload(json: unknown): Obj | null {
  if (typeof json !== "string") return null;
  try { const p: unknown = JSON.parse(json); return isObj(p) ? p : null; } catch { return null; }
}

/** Shape check before anything is displayed. Signature checks remain the verifier's job. */
export function validateRun(r: unknown): { ok: true; run: RtosTelemetryRun } | { ok: false; reason: string } {
  if (!isObj(r)) return { ok: false, reason: "Response is not a JSON object." };
  if (r.schema !== RUN_SCHEMA) {
    const s = typeof r.schema === "string" ? r.schema : "missing";
    if (/office|nuclear/i.test(s)) return { ok: false, reason: `Rejected a governance access packet (${s}); this view accepts only ${RUN_SCHEMA}.` };
    return { ok: false, reason: `Unexpected run schema ${s}; expected ${RUN_SCHEMA}.` };
  }
  if (r.source !== "api-host") return { ok: false, reason: "Run source is not api-host." };
  for (const k of ["runId", "createdAt", "keyFingerprint", "publicKeySpkiBase64", "signingTrust", "executionScope"])
    if (typeof r[k] !== "string") return { ok: false, reason: `Run field ${k} is missing.` };
  if (!Array.isArray(r.receipts) || r.receipts.length === 0) return { ok: false, reason: "Run carries no receipts." };
  for (const [i, x] of r.receipts.entries()) {
    if (!isObj(x) || typeof x.payloadJson !== "string" || typeof x.signatureBase64 !== "string"
      || typeof x.receiptHash !== "string" || typeof x.predecessorHash !== "string")
      return { ok: false, reason: `Receipt ${i + 1} is malformed.` };
    const p = parsePayload(x.payloadJson);
    const pol = isObj(p?.policy) ? p!.policy as Obj : null;
    if (pol?.mode === "generated-nuclear-records" || isObj(p?.nuclearContext))
      return { ok: false, reason: "Rejected a nuclear record-access packet; this view accepts only RTOS execution receipts." };
    if (p?.schema !== RECEIPT_SCHEMA) return { ok: false, reason: `Receipt ${i + 1} payload schema is not ${RECEIPT_SCHEMA}.` };
  }
  return { ok: true, run: r as unknown as RtosTelemetryRun };
}

export type Field = { state: "ok"; text: string } | { state: "unavailable" | "invalid"; text: string };
const ok = (text: string): Field => ({ state: "ok", text });
const UN: Field = { state: "unavailable", text: "unavailable" };
const INV: Field = { state: "invalid", text: "invalid" };

export function str(o: unknown, k: string, allowed?: readonly string[]): Field {
  if (!isObj(o) || !(k in o) || o[k] === undefined) return UN;
  const v = o[k];
  if (typeof v !== "string" || v.length === 0) return INV;
  if (allowed && !allowed.includes(v)) return INV;
  return ok(v);
}
export function num(o: unknown, k: string): Field {
  if (!isObj(o) || !(k in o) || o[k] === undefined) return UN;
  const v = o[k];
  return typeof v === "number" && Number.isFinite(v) ? ok(String(v)) : INV;
}
export function bool(o: unknown, k: string): Field {
  if (!isObj(o) || !(k in o) || o[k] === undefined) return UN;
  return typeof o[k] === "boolean" ? ok(String(o[k])) : INV;
}
export function nullableStr(o: unknown, k: string): Field {
  if (!isObj(o) || !(k in o) || o[k] === undefined) return UN;
  const v = o[k];
  if (v === null) return ok("null");
  return typeof v === "string" ? ok(v) : INV;
}
export function digitStr(o: unknown, k: string): Field {
  const f = str(o, k);
  return f.state === "ok" && !/^\d+$/.test(f.text) ? INV : f;
}

export interface LogEvent { sequence: number; recordedAt: string; monotonicOffsetNs: Field; eventType: string; outcome: string; message: string; details: Obj }
export function readLog(p: Obj | null): { events: LogEvent[]; malformed: number; present: boolean } {
  const raw = p?.executionLog;
  if (!Array.isArray(raw)) return { events: [], malformed: 0, present: false };
  const events: LogEvent[] = []; let malformed = 0;
  for (const e of raw) {
    if (isObj(e) && typeof e.sequence === "number" && typeof e.recordedAt === "string" && typeof e.eventType === "string"
      && typeof e.outcome === "string" && typeof e.message === "string") {
      const mo = e.monotonicOffsetNs;
      events.push({ sequence: e.sequence, recordedAt: e.recordedAt, eventType: e.eventType, outcome: e.outcome, message: e.message,
        monotonicOffsetNs: mo === undefined ? UN : typeof mo === "string" && /^\d+$/.test(mo) ? ok(mo) : typeof mo === "number" && Number.isFinite(mo) ? ok(String(mo)) : INV,
        details: isObj(e.details) ? e.details : {} });
    } else malformed++;
  }
  return { events, malformed, present: true };
}

export function downloadRtosEvidence(run: RtosTelemetryRun) {
  const form = document.createElement("form");
  form.method = "POST";
  form.action = `${getApiBase().replace(/\/$/, "")}/api/public/rtos-telemetry/download`;
  form.target = "_blank";
  form.rel = "noopener noreferrer";
  form.style.display = "none";
  const input = document.createElement("input");
  input.type = "hidden"; input.name = "bundleJson"; input.value = JSON.stringify(run);
  form.appendChild(input);
  document.body.appendChild(form);
  try { form.submit(); } finally { setTimeout(() => form.remove(), 10000); }
}
