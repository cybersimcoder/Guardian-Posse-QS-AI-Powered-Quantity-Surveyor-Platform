import { API_BASE } from "../lib/api";

export interface SignedFleetNode {
  nodeId: string;
  role: string | null;
  keyId: string | null;
  lastVerifiedAt: string | null;
  lastReceivedAt: string | null;
  lastIssuedAt?: string | null;
  receiptHash: string | null;
  epochSeq: number | string | null;
  payload: Record<string, unknown> | null;
  status: "online" | "stale" | "enrolled";
}

export interface SignedFleet {
  nodes: SignedFleetNode[];
  freshnessSeconds: number;
  capturedAt: string;
}

const validTime = (value: unknown): value is string =>
  typeof value === "string" && Number.isFinite(Date.parse(value));
const optionalTime = (value: unknown) => value == null || validTime(value);
const optionalString = (value: unknown) => value == null || typeof value === "string";

/** Reject mismatched/HTML responses instead of accidentally showing an empty or offline fleet. */
export function parseSignedFleet(value: unknown): SignedFleet {
  if (!value || typeof value !== "object") throw new Error("Invalid signed fleet response");
  const data = value as Record<string, unknown>;
  if (!Array.isArray(data.nodes) || !validTime(data.capturedAt)
    || typeof data.freshnessSeconds !== "number" || !Number.isFinite(data.freshnessSeconds)
    || data.freshnessSeconds <= 0
    || !data.nodes.every((entry: unknown) => {
      if (!entry || typeof entry !== "object") return false;
      const node = entry as Record<string, unknown>;
      return typeof node.nodeId === "string" && /^[A-Za-z0-9._:-]{2,128}$/.test(node.nodeId)
        && optionalString(node.role) && optionalString(node.keyId)
        && optionalTime(node.lastVerifiedAt) && optionalTime(node.lastReceivedAt)
        && optionalTime(node.lastIssuedAt)
        && optionalString(node.receiptHash)
        && (node.epochSeq == null || typeof node.epochSeq === "number" || typeof node.epochSeq === "string")
        && (node.payload == null || (typeof node.payload === "object" && !Array.isArray(node.payload)))
        && ["online", "stale", "enrolled"].includes(String(node.status));
    })) throw new Error("Invalid signed fleet response");
  return data as unknown as SignedFleet;
}

export async function fetchSignedFleet(getToken: () => Promise<string | null>): Promise<SignedFleet> {
  const token = await getToken();
  const response = await fetch(`${API_BASE}telemetry/signed-fleet/mine`, {
    credentials: "include",
    headers: token ? { Authorization: `Bearer ${token}` } : {},
  });
  if (!response.ok) throw new Error(`Signed fleet unavailable (HTTP ${response.status})`);
  return parseSignedFleet(await response.json());
}

export function hasSignedEvidence(node: SignedFleetNode): boolean {
  return Boolean(node.keyId?.trim() || (node.lastVerifiedAt && node.receiptHash?.trim()));
}

/** Status is recomputed from verified evidence at render time; a missed poll cannot keep a node online. */
export function effectiveSignedStatus(
  node: SignedFleetNode, freshnessSeconds: number, now = Date.now(), capturedAt?: string,
): "online" | "stale" | "enrolled" {
  if (!node.lastVerifiedAt || !node.receiptHash) return "enrolled";
  const received = node.lastReceivedAt ? Date.parse(node.lastReceivedAt) : NaN;
  const verified = Date.parse(node.lastVerifiedAt);
  const age = now - Math.min(received, verified);
  const snapshotAge = capturedAt ? now - Date.parse(capturedAt) : 0;
  return node.status === "online" && Number.isFinite(age) && age >= 0
    && age <= freshnessSeconds * 1000 && snapshotAge <= freshnessSeconds * 1000
    ? "online" : "stale";
}

export function signedPayloadFacts(payload: Record<string, unknown> | null): { label: string; value: string }[] {
  if (!payload) return [];
  const facts: { label: string; value: string }[] = [];
  for (const key of ["health", "role", "homeId", "hostname", "uptime", "uptimeSeconds", "cpuTempC", "temperatureC", "memoryPercent", "diskPercent"]) {
    const value = payload[key];
    if (typeof value === "string" || typeof value === "number" || typeof value === "boolean") {
      facts.push({ label: key.replace(/([A-Z])/g, " $1"), value: String(value).slice(0, 100) });
    } else if (key === "health" && value && typeof value === "object" && !Array.isArray(value)) {
      for (const [nestedKey, nestedValue] of Object.entries(value).slice(0, 6)) {
        if (["string", "number", "boolean"].includes(typeof nestedValue))
          facts.push({ label: `health / ${nestedKey}`, value: String(nestedValue).slice(0, 100) });
      }
    }
  }
  return facts;
}