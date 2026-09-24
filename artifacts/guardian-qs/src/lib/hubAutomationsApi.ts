import { apiHeaders, getApiBase } from "./api";

export const HUB_AUTOMATIONS_BASE = `${getApiBase()}/api/hub-automations`;

export async function hubAutomationFetch(path: string, opts: RequestInit = {}) {
  try {
    const response = await fetch(`${HUB_AUTOMATIONS_BASE}${path}`, {
      ...opts,
      headers: { ...apiHeaders(), ...opts.headers },
    });
    if (!response.headers.get("content-type")?.includes("application/json")) {
      return { ok: false, error: `Hub Automations API returned a non-JSON response (HTTP ${response.status}).` };
    }
    const data = await response.json();
    if (!response.ok) {
      return { ok: false, error: typeof data.error === "string" ? data.error : `Hub Automations API returned HTTP ${response.status}.` };
    }
    return data;
  } catch (error) {
    return { ok: false, error: error instanceof Error ? error.message : "Hub Automations API request failed." };
  }
}