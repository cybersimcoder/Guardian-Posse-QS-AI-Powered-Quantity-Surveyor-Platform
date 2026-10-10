import { getApiBase } from "./api";
import { evidenceSession } from "./hubAgentEvidenceClient";

export type LearningSession = ReturnType<typeof evidenceSession>;

/** Capture one verified-session transport; never mix local bearer credentials with cookies. */
export async function learningRequest(
  session: LearningSession,
  path: string,
  body?: Record<string, unknown>,
  signal?: AbortSignal,
) {
  if (evidenceSession(session.local).key !== session.key) throw new Error("Session changed. Refresh before taking an evidence action.");
  if (session.local && !session.token) throw new Error("Sign in before loading or reviewing Hub evidence.");
  const prefix = session.local ? "/api/platform/hub-governor/learning" : "/api/governed-learning";
  const response = await fetch(`${getApiBase()}${prefix}${path}`, {
    method: body ? "POST" : "GET", signal,
    credentials: session.local ? "omit" : "same-origin",
    headers: { ...(session.token ? { Authorization: `Bearer ${session.token}` } : {}), "Content-Type": "application/json" },
    ...(body ? { body: JSON.stringify(body) } : {}),
  });
  let result: any;
  try { result = await response.json(); }
  catch { throw new Error(`Evidence API returned an invalid response (HTTP ${response.status}); this is not a verified empty result.`); }
  if (!response.ok) {
    const detail = typeof result?.error === "string" ? result.error.slice(0, 500) : "";
    const message = response.status === 401 ? "Authentication failed. Refresh the Hub session."
      : response.status === 403 ? "An evidence administrator is required for this action."
      : response.status === 404 ? "Evidence endpoint or owner-bound record not found; the reviewed Hub update may not be installed."
      : response.status === 409 ? "Evidence or approval changed. Refresh and check the prerequisites."
      : response.status === 429 ? "Evidence requests are rate-limited. Wait before retrying."
      : "Evidence storage or its API is unavailable.";
    throw new Error(`${message}${detail ? ` ${detail}` : ""}`);
  }
  return result;
}

export function evidenceArray<T>(result: any, field: string): T[] {
  if (!Array.isArray(result?.[field])) throw new Error("Evidence API returned an invalid list; this is not a verified empty result.");
  return result[field];
}
