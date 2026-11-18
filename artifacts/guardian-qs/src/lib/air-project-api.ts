import { apiHeaders, getApiBase, getStoredToken } from "@/lib/api";

import type { AirUploadList, AirUploadRecord } from "@workspace/api-client-react";
export type { AirUploadList, AirUploadRecord };
export type AirStorageMode = AirUploadRecord["storageMode"];
export const AIR_XLSX_MAX = 12_000_000;
export const AIR_PAGE = 50;

const root = (projectId: number) => `${getApiBase()}/api/projects/${projectId}/air-monitoring/uploads`;
const authHeaders = (extra?: Record<string, string>) => {
  const h = apiHeaders(extra);
  if (!extra?.["Content-Type"]) delete h["Content-Type"];
  return h;
};

async function failure(r: Response, what: string): Promise<never> {
  let detail = "";
  try { const b = await r.json(); detail = typeof b?.error === "string" ? b.error : typeof b?.message === "string" ? b.message : ""; } catch { /* non-JSON */ }
  throw new Error(`${what} failed (HTTP ${r.status})${detail ? `: ${detail}` : ""}.`);
}
async function json<T>(r: Response, what: string): Promise<T> {
  if (!r.ok) await failure(r, what);
  return r.json() as Promise<T>;
}

export async function sha256Hex(bytes: ArrayBuffer): Promise<string> {
  const d = await crypto.subtle.digest("SHA-256", bytes);
  return [...new Uint8Array(d)].map(b => b.toString(16).padStart(2, "0")).join("");
}

export async function listAirUploads(projectId: number, offset: number): Promise<AirUploadList> {
  const r = await fetch(`${root(projectId)}?offset=${offset}`, { headers: authHeaders(), credentials: "include" });
  return json<AirUploadList>(r, "Loading saved uploads");
}

/** Relative /api URLs carry the session; external presigned URLs never receive credentials. */
function isLocalApiUrl(url: string) {
  if (url.startsWith("/")) return !url.startsWith("//");
  try { return new URL(url, window.location.href).origin === window.location.origin; } catch { return false; }
}

export async function saveAirDraft(projectId: number, file: File, sha256: string, draftJson: string): Promise<AirUploadRecord> {
  if (draftJson.length > 500_000) throw new Error("Calculation snapshot exceeds the 500,000 character limit. Narrow the report dates.");
  const token = getStoredToken();
  if (!token) throw new Error("An authenticated project session is required. Nothing saved.");
  const sameSession = () => {
    if (getStoredToken() !== token) throw new Error("Project session changed during upload. Save is unconfirmed; no further upload step was sent.");
  };
  const reserve = await json<{ id: string; uploadUrl: string; storageMode: AirStorageMode }>(
    await fetch(root(projectId), { method: "POST", credentials: "include", headers: apiHeaders(), body: JSON.stringify({ filename: file.name, bytes: file.size, sha256 }) }),
    "Reserving upload",
  );
  sameSession();
  const local = isLocalApiUrl(reserve.uploadUrl);
  const target = local && reserve.uploadUrl.startsWith("/api") ? `${getApiBase()}${reserve.uploadUrl}` : reserve.uploadUrl;
  const put = await fetch(target, {
    method: "PUT", body: file,
    headers: local ? authHeaders({ "Content-Type": "application/octet-stream" }) : { "Content-Type": "application/octet-stream" },
    ...(local ? { credentials: "include" as const } : { credentials: "omit" as const }),
  });
  sameSession();
  if (!put.ok) await failure(put, "Uploading original bytes");
  const saved = await json<AirUploadRecord>(
    await fetch(`${root(projectId)}/${encodeURIComponent(reserve.id)}/complete`, { method: "POST", credentials: "include", headers: apiHeaders(), body: JSON.stringify({ draftJson }) }),
    "Completing saved draft",
  );
  sameSession();
  return saved;
}

/** Reads back retained bytes and refuses them unless they re-hash to the recorded SHA-256. */
export async function readVerifiedOriginal(projectId: number, rec: AirUploadRecord): Promise<File> {
  const r = await fetch(`${root(projectId)}/${encodeURIComponent(rec.id)}/bytes`, { headers: authHeaders(), credentials: "include" });
  if (!r.ok) await failure(r, "Reading original workbook");
  const bytes = await r.arrayBuffer();
  if (bytes.byteLength > AIR_XLSX_MAX) throw new Error(`Retained file exceeds the 12 MB limit (${bytes.byteLength.toLocaleString()} bytes). Not opened.`);
  if (bytes.byteLength !== rec.bytes) throw new Error(`Byte length mismatch: read ${bytes.byteLength.toLocaleString()}, record says ${rec.bytes.toLocaleString()}. Not opened.`);
  const hash = await sha256Hex(bytes);
  if (hash !== rec.sha256) throw new Error(`Integrity check failed: retained bytes hash to ${hash.slice(0, 12)}…, record says ${rec.sha256.slice(0, 12)}…. Not opened.`);
  return new File([bytes], rec.filename, { type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" });
}

export async function getAirCalculation(projectId: number, id: string): Promise<string> {
  const b = await json<{ draftJson: string }>(
    await fetch(`${root(projectId)}/${encodeURIComponent(id)}/calculation`, { headers: authHeaders(), credentials: "include" }),
    "Loading calculation draft",
  );
  return b.draftJson;
}

export type SavedAirDaily = { date: string; location: string; alpha: number | null; beta: number | null; samples: number; flags: string[] };
export type SavedAirSnapshot = {
  version: 1; status: "unapproved"; sourceSha256: string; method: string; generatedAt: string;
  config?: { startDate?: string; endDate?: string; projectName?: string };
  rawContext?: { serial?: string; alphaField?: string; betaField?: string; assignment?: { location?: string; monitorId?: string } };
  daily: SavedAirDaily[];
};
/** Parses a stored snapshot, refusing unsupported versions, non-unapproved status, or a source hash that differs from the record. */
export function parseAirSnapshot(draftJson: string, rec: AirUploadRecord): SavedAirSnapshot {
  let v: unknown;
  try { v = JSON.parse(draftJson); } catch { throw new Error("Saved calculation is not valid JSON. Not displayed."); }
  const o = v as Partial<SavedAirSnapshot> | null;
  if (!o || typeof o !== "object") throw new Error("Saved calculation is not an object. Not displayed.");
  if (o.version !== 1) throw new Error(`Unsupported snapshot version ${String(o.version)}. Not displayed.`);
  if (o.status !== "unapproved") throw new Error(`Unexpected snapshot status ${String(o.status)}. Not displayed.`);
  if (o.sourceSha256 !== rec.sha256) throw new Error("Snapshot source SHA-256 does not match the saved original. Not displayed.");
  if (!Array.isArray(o.daily)) throw new Error("Snapshot has no daily table. Not displayed.");
  const nullableNumber = (v: unknown) => v === null || (typeof v === "number" && Number.isFinite(v));
  if (typeof o.method !== "string" || typeof o.generatedAt !== "string" || o.daily.length > 5000 ||
      o.daily.some(row => !row || typeof row !== "object" || typeof row.date !== "string" ||
        typeof row.location !== "string" || !nullableNumber(row.alpha) || !nullableNumber(row.beta) ||
        !Number.isSafeInteger(row.samples) || row.samples < 0 ||
        !Array.isArray(row.flags) || row.flags.some(flag => typeof flag !== "string"))) {
    throw new Error("Saved daily table has invalid field types. Not displayed.");
  }
  const raw = o.rawContext;
  if (raw !== undefined && (!raw || typeof raw !== "object" ||
      [raw.serial, raw.alphaField, raw.betaField].some(v => v !== undefined && typeof v !== "string") ||
      (raw.assignment !== undefined && (!raw.assignment || typeof raw.assignment !== "object" ||
        [raw.assignment.location, raw.assignment.monitorId].some(v => v !== undefined && typeof v !== "string"))))) {
    throw new Error("Saved source context has invalid field types. Not displayed.");
  }
  return o as SavedAirSnapshot;
}

export function saveBlob(name: string, blob: Blob) {
  const url = URL.createObjectURL(blob); const a = document.createElement("a");
  a.href = url; a.download = name; a.click(); setTimeout(() => URL.revokeObjectURL(url), 500);
}
