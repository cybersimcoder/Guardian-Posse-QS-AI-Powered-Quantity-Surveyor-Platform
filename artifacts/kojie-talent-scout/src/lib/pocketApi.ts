import { API_BASE } from "./api";
import { authHeaders, getSession } from "./auth";
import { getRecruitingSessionId } from "./recruitingApi";
import { ownerKey } from "./recruiting-forward-plan";

export const POCKET_TIMEOUT_MS = 35_000;

import type { PocketImportRecord, PocketPreview as GeneratedPocketPreview, PocketSections as GeneratedPocketSections } from "@workspace/api-client-react";

export type PocketSections = GeneratedPocketSections;
export type PocketImportMeta = PocketImportRecord;
export type PocketPreview = GeneratedPocketPreview;
export interface PocketScope { owner: string; email: string; contactId: number }

export const currentPocketScope = (contactId: number): PocketScope => ({ owner: ownerKey(), email: getSession()?.email ?? "", contactId });
export const sameScope = (a: PocketScope, b: PocketScope) => a.owner === b.owner && a.email === b.email && a.contactId === b.contactId;

export const pocketKeys = {
  list: (s: PocketScope) => ["pocket-imports", s.owner, s.email, s.contactId] as const,
  detail: (s: PocketScope, id: number) => ["pocket-imports", s.owner, s.email, s.contactId, id] as const,
};

const SHARE_RE = /^https:\/\/app\.heypocket\.com\/app\/share\/[A-Za-z0-9_-]+\/?$/;
export const isPocketShareUrl = (u: string) => SHARE_RE.test(u.trim());

const base = (id: number) => `recruiting/contacts/${encodeURIComponent(String(id))}/pocket-imports`;

export class PocketStaleError extends Error { constructor() { super("Scope changed; result discarded"); this.name = "PocketStaleError"; } }
export class PocketTimeoutError extends Error { constructor(mutating: boolean) {
  super(mutating ? "The request timed out after 35 seconds. The server may or may not have completed it; refresh the list to check before retrying." : "Request timed out after 35 seconds");
  this.name = "PocketTimeoutError"; } }

async function req<T>(scope: PocketScope, path: string, init: RequestInit = {}, external?: AbortSignal): Promise<T> {
  if (external?.aborted || !sameScope(scope, currentPocketScope(scope.contactId))) throw new PocketStaleError();
  const mutating = !!init.method && init.method !== "GET";
  const ctl = new AbortController();
  let timer: ReturnType<typeof setTimeout> | undefined;
  let onAbort: (() => void) | undefined;
  const guard = new Promise<never>((_, reject) => {
    timer = setTimeout(() => { reject(new PocketTimeoutError(mutating)); ctl.abort(); }, POCKET_TIMEOUT_MS);
    onAbort = () => { reject(new PocketStaleError()); ctl.abort(); };
    external?.addEventListener("abort", onAbort);
  });
  guard.catch(() => undefined);
  const work = (async () => {
    const res = await fetch(`${API_BASE}${path}`, {
      ...init, credentials: "omit", signal: ctl.signal,
      headers: { "Content-Type": "application/json", Authorization: "", ...authHeaders(), "X-Recruiting-Session": getRecruitingSessionId() },
    });
    let body: any = null;
    try { body = await res.json(); } catch { /* non-json */ }
    if (!res.ok) {
      const d = typeof body?.detail === "string" ? body.detail : typeof body?.message === "string" ? body.message : typeof body?.error === "string" ? body.error : "";
      throw new Error(d ? `${d} (${res.status})` : `Request failed (${res.status})`);
    }
    return body as T;
  })();
  work.catch(() => undefined);
  try {
    const out = await Promise.race([work, guard]);
    if (!sameScope(scope, currentPocketScope(scope.contactId))) throw new PocketStaleError();
    return out;
  } catch (e) {
    if (e instanceof PocketStaleError || e instanceof PocketTimeoutError) throw e;
    if ((e as Error)?.name === "AbortError") throw new PocketStaleError();
    throw e;
  } finally {
    if (timer) clearTimeout(timer);
    if (onAbort) external?.removeEventListener("abort", onAbort);
  }
}

export const listPocketImports = (s: PocketScope, signal?: AbortSignal) =>
  req<{ imports: PocketImportMeta[] }>(s, base(s.contactId), {}, signal).then((r) => r.imports);
export const previewPocketImport = (s: PocketScope, url: string, signal?: AbortSignal) =>
  req<{ previewToken: string; preview: PocketPreview }>(s, `${base(s.contactId)}/preview`, { method: "POST", body: JSON.stringify({ url: url.trim() }) }, signal);
export const savePocketImport = (s: PocketScope, previewToken: string, signal?: AbortSignal) =>
  req<{ import: PocketImportMeta; duplicate: boolean }>(s, base(s.contactId), { method: "POST", body: JSON.stringify({ previewToken, confirmCandidate: true }) }, signal);
export const getPocketImport = (s: PocketScope, id: number, signal?: AbortSignal) =>
  req<{ import: PocketImportMeta; content: PocketPreview }>(s, `${base(s.contactId)}/${encodeURIComponent(String(id))}`, {}, signal);
export const deletePocketImport = (s: PocketScope, id: number, signal?: AbortSignal) =>
  req<{ deleted: boolean }>(s, `${base(s.contactId)}/${encodeURIComponent(String(id))}`, { method: "DELETE" }, signal);
