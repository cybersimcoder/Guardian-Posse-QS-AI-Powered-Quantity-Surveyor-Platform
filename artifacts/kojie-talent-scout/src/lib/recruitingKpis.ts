import type { RecruitingKpiSnapshot } from "@workspace/api-client-react";
import { API_BASE, recruitingHeaders } from "./recruitingApi";

export async function fetchRecruitingKpis(days: number, signal?: AbortSignal): Promise<RecruitingKpiSnapshot> {
  const response = await fetch(`${API_BASE}/api/recruiting/kpis?days=${days}`, {
    headers: recruitingHeaders(), signal,
  });
  if (!response.ok) throw new Error(`Recruiting KPI read failed (${response.status})`);
  const data = await response.json();
  const count = (v: unknown) => v === null || (typeof v === "number" && Number.isSafeInteger(v) && v >= 0);
  const percent = (v: unknown) => v === null || (typeof v === "number" && Number.isFinite(v) && v >= 0 && v <= 100);
  if (!data || typeof data.capturedAt !== "string" || !Number.isFinite(Date.parse(data.capturedAt)) ||
    typeof data.since !== "string" || !Number.isFinite(Date.parse(data.since)) || data.days !== days ||
    !["personnelTotal", "personnelAdditions", "positionsIdentified", "positionsPosted", "wins", "losses"].every(key => count(data[key])) ||
    !percent(data.winPercent) || !["available", "unavailable"].includes(data.sourceState) ||
    typeof data.sourcesTruncated !== "boolean" || !Array.isArray(data.sources) || data.sources.length > 50 ||
    !data.sources.every((s: Record<string, unknown>) => s && typeof s.source === "string" &&
      ["people", "wins", "closed"].every(key => typeof s[key] === "number" && count(s[key])) && percent(s.score))) {
    throw new Error("Recruiting KPI response is invalid");
  }
  return data;
}
