import { API_BASE, type DailyActionBrief } from "./api";
import { authHeaders } from "./auth";

export interface BriefSchedule {
  owner_email: string;
  enabled: boolean;
  local_time: string;
  time_zone: string;
  updated_at?: string;
}

export interface ScheduledBrief {
  business_date: string;
  status: "running" | "completed" | "failed";
  generated_at: string | null;
  snapshot: DailyActionBrief | null;
}

export interface BriefScheduleResponse {
  schedule: BriefSchedule;
  latest: ScheduledBrief | null;
}

async function scheduleRequest(init?: RequestInit): Promise<BriefScheduleResponse> {
  const response = await fetch(`${API_BASE}recruiting/agent/daily-brief/schedule`, {
    ...init,
    credentials: "include",
    headers: { "Content-Type": "application/json", ...authHeaders(), ...init?.headers },
  });
  const body = await response.json().catch(() => null);
  if (!response.ok) throw new Error(body?.message ?? body?.error ?? `Schedule unavailable (${response.status})`);
  return body as BriefScheduleResponse;
}

export const getBriefSchedule = () => scheduleRequest();

export const saveBriefSchedule = (input: { enabled: boolean; localTime: string; timeZone: string }) =>
  scheduleRequest({ method: "POST", body: JSON.stringify(input) });