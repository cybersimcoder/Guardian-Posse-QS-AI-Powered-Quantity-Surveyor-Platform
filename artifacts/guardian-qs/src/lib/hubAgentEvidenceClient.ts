import { getApiBase, getStoredToken } from "./api";

let previousToken: string | null | undefined;
let sessionEpoch = 0;
let previousSubject: string | undefined;
export function evidenceSession(forceLocal: boolean, subject?: string) {
  let localToken: string | null = null;
  try { localToken = localStorage.getItem("platform_token"); } catch { /* sign-in unavailable */ }
  const selectedToken = getStoredToken();
  const local = forceLocal || (!!localToken && !selectedToken);
  const token = local ? localToken : selectedToken;
  if (token !== previousToken) { previousToken = token; sessionEpoch++; }
  if (subject !== undefined && subject !== previousSubject) { previousSubject = subject; sessionEpoch++; }
  return { local, token, key: `${local ? "local" : "hosted"}-${sessionEpoch}` };
}

export class HubEvidenceError extends Error {
  constructor(public status: number) {
    super(status === 401 ? "Sign in to the local Hub or refresh your hosted session. Authentication failed; this is not zero evidence."
      : status === 403 ? "A local operator account is required to collect evidence."
      : status === 404 ? "This API does not have the evidence endpoint installed. A reviewed source update is required."
      : status === 409 ? "Collection must run through the actual Apple Silicon Mac Hub API, not the hosted API."
      : status === 429 ? "Collection is rate-limited. Wait a minute before retrying."
      : "Evidence storage or the API is unavailable. No successful collection is confirmed.");
  }
}

export async function fetchHubEvidence(
  session: ReturnType<typeof evidenceSession>,
  collect = false,
  signal?: AbortSignal,
) {
  const path = session.local
    ? "/api/platform/hub-governor/agent-evidence"
    : "/api/operational-convergence/summary";
  if (collect && !session.local) throw new HubEvidenceError(409);
  const response = await fetch(`${getApiBase()}${path}`, {
    method: collect ? "POST" : "GET",
    credentials: session.local ? "omit" : "same-origin",
    headers: {
      "Content-Type": "application/json",
      ...(session.token ? { Authorization: `Bearer ${session.token}` } : {}),
    },
    ...(collect ? { body: JSON.stringify({ confirmed: true }) } : {}),
    signal,
  });
  if (!response.ok) throw new HubEvidenceError(response.status);
  return response.json();
}
