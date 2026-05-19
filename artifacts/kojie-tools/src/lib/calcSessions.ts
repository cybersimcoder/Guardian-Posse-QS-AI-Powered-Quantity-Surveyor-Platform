/**
 * calcSessions — Tier 2 client.
 * Saves calculator results to the Guardian QS API so they appear in the project
 * "Saved Calculations" panel.
 */

const BASE = ((import.meta as any).env?.BASE_URL ?? "").replace(/\/$/, "");
const API_PREFIX = import.meta.env.PROD ? "" : BASE.replace("/kojie-tools", "/api-server");
export const SESSIONS_API    = API_PREFIX + "/api/calc-sessions";
export const PROJECTS_API    = API_PREFIX + "/api/projects";

export interface GuardianProject {
  id:   number;
  name: string;
  clientName: string | null;
  status: string;
}

export async function fetchUserProjects(email: string): Promise<GuardianProject[]> {
  if (!email.trim()) return [];
  try {
    const res = await fetch(PROJECTS_API, {
      headers: { "x-user-email": email.trim() },
    });
    if (!res.ok) return [];
    const data = await res.json();
    return Array.isArray(data) ? data : [];
  } catch {
    return [];
  }
}

export interface CalcSessionPayload {
  projectId:    number;
  userEmail:    string;
  tool:         string;
  toolLabel:    string;
  sessionLabel: string;
  inputs:       Record<string, any>;
  outputs:      Record<string, any>;
}

export async function saveCalcSession(payload: CalcSessionPayload): Promise<{ ok: boolean; id?: number }> {
  try {
    const res = await fetch(SESSIONS_API, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    });
    if (!res.ok) return { ok: false };
    const data = await res.json();
    return { ok: true, id: data.id };
  } catch {
    return { ok: false };
  }
}
