// API base resolution mirrors the sibling artifacts: in production the
// api-server router answers under /api/; in development the workspace proxy
// forwards /api-server/api/ to the backend artifact.
export const API_BASE = import.meta.env.PROD
  ? "/api/"
  : import.meta.env.BASE_URL.replace("/verified-legal-ai/", "/api-server/api/");

export type AgentStatus = "pass" | "flag" | "fail";

export interface AgentReport {
  id: string;
  name: string;
  role: string;
  status: AgentStatus;
  summary: string;
  findings: string[];
}

export interface Citation {
  authority: string;
  type: string;
  treatment: string;
  pinpoint: string;
}

export type Verdict = "verified" | "caveated" | "abstained";

export interface VerificationResult {
  source: "ai" | "curated";
  question: string;
  jurisdiction: string;
  draftThesis: string;
  verifiedAnswer: string;
  confidence: number;
  confidenceLabel: string;
  verdict: Verdict;
  passes: string[];
  agents: AgentReport[];
  citations: Citation[];
  caveats: string[];
  provenance: string[];
}

export interface SeedScenario {
  key: string;
  label: string;
  jurisdiction: string;
}

export async function fetchScenarios(): Promise<SeedScenario[]> {
  try {
    const res = await fetch(`${API_BASE}legal-verify/scenarios`, {
      credentials: "include",
    });
    if (!res.ok) return [];
    const data = await res.json();
    return Array.isArray(data?.scenarios) ? data.scenarios : [];
  } catch {
    return [];
  }
}

export async function runVerification(
  question: string,
  jurisdiction: string,
): Promise<VerificationResult> {
  const res = await fetch(`${API_BASE}legal-verify`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    credentials: "include",
    body: JSON.stringify({ question, jurisdiction }),
  });
  if (res.status === 401) {
    throw new Error("Please sign in to run the demo.");
  }
  if (!res.ok) {
    let msg = "Verification request failed.";
    try {
      const body = await res.json();
      if (body?.error) msg = body.error;
    } catch {
      /* ignore */
    }
    throw new Error(msg);
  }
  return res.json();
}
