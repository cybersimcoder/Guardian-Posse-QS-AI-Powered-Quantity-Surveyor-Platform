import { apiHeaders, getApiBase } from "@/lib/api";
import type { RadiologicalEvidenceRun, RadiologicalDemoInput } from "@workspace/api-client-react";
export type { RadiologicalEvidenceRun, RadiologicalDemoInput };

export const RADIOLOGICAL_TIMEOUT_MS = 30_000;
export const RADIOLOGICAL_DEFAULTS: RadiologicalDemoInput = { grossCounts: 2400, backgroundCounts: 400, sampleMinutes: 10, backgroundMinutes: 10, efficiency: 0.25, areaCm2: 100 };

const url = (p = "") => `${getApiBase()}/api/audit-evidence/radiological-demo${p}`;

export const radiologicalKeys = {
  runs: (identity: string) => ["audit-evidence", identity, "radiological-demo", "runs"] as const,
  run: (identity: string, id: string) => ["audit-evidence", identity, "radiological-demo", "run", id] as const,
  mutation: (identity: string) => ["audit-evidence", identity, "radiological-demo", "create"] as const,
};

export class RadiologicalApiError extends Error {
  constructor(message: string, public status: number, public persistenceUnknown = false) { super(message); }
}

async function fail(r: Response, what: string): Promise<never> {
  let detail = "";
  try { const b = await r.json(); detail = typeof b?.error === "string" ? b.error : typeof b?.message === "string" ? b.message : ""; } catch { /* non-JSON */ }
  const auth = r.status === 401 || r.status === 403 ? " Sign in again with the account that owns these records." : "";
  throw new RadiologicalApiError(`${what} failed (HTTP ${r.status})${detail ? `: ${detail}` : ""}.${auth}`, r.status, r.status >= 500);
}

/** Merges caller abort with a hard 30 s cap. */
function capped(signal?: AbortSignal) {
  const ctl = new AbortController();
  let timedOut = false;
  const t = setTimeout(() => { timedOut = true; ctl.abort(); }, RADIOLOGICAL_TIMEOUT_MS);
  const onAbort = () => ctl.abort();
  if (signal) { if (signal.aborted) ctl.abort(); else signal.addEventListener("abort", onAbort, { once: true }); }
  return { signal: ctl.signal, timedOut: () => timedOut, done: () => { clearTimeout(t); signal?.removeEventListener("abort", onAbort); } };
}

async function get<T>(path: string, what: string, signal?: AbortSignal): Promise<T> {
  const c = capped(signal);
  try {
    const h = apiHeaders(); delete h["Content-Type"];
    const r = await fetch(url(path), { headers: h, credentials: "include", signal: c.signal });
    if (!r.ok) await fail(r, what);
    return await r.json() as T;
  } catch (e) {
    if (c.timedOut()) throw new RadiologicalApiError(`${what} timed out after 30 seconds.`, 0);
    throw e;
  } finally { c.done(); }
}

export const listRadiologicalRuns = (signal?: AbortSignal) => get<{ runs: RadiologicalEvidenceRun[] }>("", "Loading radiological demo runs", signal);
export const getRadiologicalRun = (id: string, signal?: AbortSignal) => get<RadiologicalEvidenceRun>(`/${encodeURIComponent(id)}`, "Rechecking stored run", signal);

/** Resolves only on HTTP 201 with a run body. Network failure or timeout => persistence unknown. */
export async function createRadiologicalRun(input: RadiologicalDemoInput, signal?: AbortSignal): Promise<RadiologicalEvidenceRun> {
  const c = capped(signal);
  let r: Response;
  try {
    r = await fetch(url(), { method: "POST", headers: { ...apiHeaders(), "Content-Type": "application/json" }, credentials: "include", body: JSON.stringify(input), signal: c.signal });
  } catch (e) {
    const why = c.timedOut() ? "No response within 30 seconds." : e instanceof Error && e.name === "AbortError" ? "Request was cancelled." : "Network failure.";
    throw new RadiologicalApiError(`${why} The run may or may not have been stored. Reload history before retrying.`, 0, true);
  } finally { c.done(); }
  if (r.status !== 201) {
    if (r.ok) throw new RadiologicalApiError(`Unexpected HTTP ${r.status}; persistence not confirmed.`, r.status, true);
    await fail(r, "Recording calculation");
  }
  const body = await r.json().catch(() => null) as RadiologicalEvidenceRun | null;
  if (!body || typeof body.id !== "string" || !Array.isArray(body.steps)) throw new RadiologicalApiError("Server response did not include a run record; persistence not confirmed.", r.status, true);
  return body;
}
