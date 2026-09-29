import { API_BASE } from "../lib/api";

export interface ReceiptAlert {
  id: number;
  nodeId: string;
  status: "open" | "recovered";
  openedAt: string;
  lastVerifiedAt: string | null;
  recoveredAt: string | null;
  reason: string;
}

export interface ReceiptAlerts {
  source: "hub_verified_signed_receipts";
  capturedAt: string;
  evaluatedAt: string | null;
  freshnessSeconds: number;
  total: number;
  openTotal: number;
  truncated: boolean;
  alerts: ReceiptAlert[];
}

export interface RelayTransport {
  online: boolean;
  registered: boolean;
  lastCheckin: string | null;
  fetchedAt: string;
}

const validTime = (value: unknown): value is string =>
  typeof value === "string" && Number.isFinite(Date.parse(value));
const nullableTime = (value: unknown) => value === null || validTime(value);
const record = (value: unknown): value is Record<string, unknown> =>
  value !== null && typeof value === "object" && !Array.isArray(value);
const count = (value: unknown) => typeof value === "number" && Number.isSafeInteger(value) && value >= 0;

export function parseReceiptAlerts(value: unknown): ReceiptAlerts {
  if (!record(value) || value.ok !== true || value.source !== "hub_verified_signed_receipts"
    || !validTime(value.capturedAt) || !nullableTime(value.evaluatedAt)
    || typeof value.freshnessSeconds !== "number" || value.freshnessSeconds <= 0
    || !Number.isFinite(value.freshnessSeconds)
    || !count(value.total) || !count(value.openTotal) || (value.openTotal as number) > (value.total as number)
    || typeof value.truncated !== "boolean" || !Array.isArray(value.alerts)
    || value.alerts.length > 100 || value.alerts.length > (value.total as number)
    || !value.alerts.every((entry: unknown) => record(entry)
      && count(entry.id) && typeof entry.nodeId === "string"
      && entry.nodeId.length > 0 && entry.nodeId.length <= 128
      && (entry.status === "open" || entry.status === "recovered")
      && validTime(entry.openedAt) && nullableTime(entry.lastVerifiedAt)
      && nullableTime(entry.recoveredAt) && typeof entry.reason === "string")) {
    throw new Error("Invalid owner receipt-alert response");
  }
  return value as unknown as ReceiptAlerts;
}

export function parseRelayTransport(value: unknown, fetchedAt: string): RelayTransport {
  if (!record(value) || typeof value.online !== "boolean" || typeof value.registered !== "boolean"
    || !nullableTime(value.lastCheckin)) throw new Error("Invalid relay transport response");
  return { online: value.online, registered: value.registered, lastCheckin: value.lastCheckin, fetchedAt };
}

async function read(url: string, getToken: () => Promise<string | null>): Promise<unknown> {
  const token = await getToken();
  const response = await fetch(`${API_BASE}${url}`, {
    credentials: "include",
    headers: token ? { Authorization: `Bearer ${token}` } : {},
  });
  if (!response.ok) throw new Error(`Telemetry unavailable (HTTP ${response.status})`);
  if (!/^application\/json(?:;|$)/i.test(response.headers.get("content-type") ?? ""))
    throw new Error("Telemetry source did not return JSON");
  return response.json();
}

export async function fetchReceiptAlerts(getToken: () => Promise<string | null>): Promise<ReceiptAlerts> {
  return parseReceiptAlerts(await read("telemetry/alerts/mine", getToken));
}

export async function fetchRelayTransport(getToken: () => Promise<string | null>): Promise<RelayTransport> {
  return parseRelayTransport(await read("relay/status", getToken), new Date().toISOString());
}