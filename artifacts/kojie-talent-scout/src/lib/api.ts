import { authHeaders, clearSession } from "./auth";

// In dev the workspace proxy strips `/api-server/*` before forwarding to the
// api-server artifact on its own port — so the frontend hits
// `/api-server/api/...` and the request lands on the api-server's `/api/...`
// router mount. In production the api-server IS the root application
// service: static artifacts (guardian-qs at `/`, kojie-tools at
// `/kojie-tools/`, talent-scout at `/talent-scout/`, etc.) are mounted at
// their own paths, and everything else hits the api-server router which is
// mounted at `/api/...`. The `/api-server/*` prefix has NO meaning in
// production — requests fall through to the root SPA static handler and
// return HTML, which jsonFetch can't parse (the user sees a generic
// "Failed to send" message). Hence: env-aware base.
export const API_BASE = import.meta.env.PROD
  ? "/api/"
  : import.meta.env.BASE_URL.replace("/talent-scout/", "/api-server/api/");

async function jsonFetch(path: string, init: RequestInit = {}) {
  const res = await fetch(`${API_BASE}${path}`, {
    ...init,
    headers: {
      "Content-Type": "application/json",
      ...authHeaders(),
      ...(init.headers ?? {}),
    },
  });
  if (res.status === 401) {
    clearSession();
  }
  let body: any = null;
  try { body = await res.json(); } catch { /* non-json */ }
  if (!res.ok) {
    const msg = body?.error ?? `Request failed (${res.status})`;
    throw new Error(msg);
  }
  return body;
}

export async function fetchIntegrationsStatus() {
  return jsonFetch("recruiting/integrations/status");
}

export async function sendOtp(email: string): Promise<{ sent: boolean }> {
  return jsonFetch("auth/send-otp", { method: "POST", body: JSON.stringify({ email }) });
}

export async function verifyOtp(email: string, code: string): Promise<{ token?: string; isAdmin?: boolean; active?: boolean }> {
  return jsonFetch("auth/verify-otp", { method: "POST", body: JSON.stringify({ email, code }) });
}

// ── Talent Scout — agent loop ────────────────────────────────────────────────
// All endpoints are admin-gated server-side. The frontend already gates routes
// via `Protected` in App.tsx, but if the token loses admin in flight, the
// server will return 401/403 and jsonFetch's 401 handler will clear the
// session so the user is bounced to /auth.

export type ScoutStatus = "active" | "paused" | "archived";

export interface Scout {
  id: number;
  name: string;
  roleTitle: string;
  brief: string;
  requirements: string | null;
  tagsJson: string[];
  weightsJson: Record<string, number>;
  status: ScoutStatus;
  createdAt: string;
  updatedAt: string;
}

export interface ScoutRun {
  id: number;
  sequenceId: number;
  status: "queued" | "running" | "completed" | "failed";
  candidatesFound: number;
  draftsCreated: number;
  error: string | null;
  triggeredBy: string;
  startedAt: string | null;
  completedAt: string | null;
  createdAt: string;
}

export type ScoutMessageStatus =
  | "draft" | "approved" | "sent" | "failed" | "cancelled" | "bounced" | "replied" | "inbound";

export interface ScoutMessage {
  id: number;
  sequenceId: number;
  contactId: number;
  runId: number | null;
  channel: "email" | string;
  subject: string;
  bodyMd: string;
  candidateScore: number | null;
  status: ScoutMessageStatus;
  approvedBy: string | null;
  approvedAt: string | null;
  sentAt: string | null;
  resendMessageId: string | null;
  inReplyToId: string | null;
  createdAt: string;
  // Joined-on-server fields (server side adds these via leftJoin so the UI
  // can render candidate cards without N+1 roundtrips).
  contactFullName: string | null;
  contactEmail: string | null;
  contactTitle: string | null;
  contactCompanyName: string | null;
  scoutName: string | null;
  scoutRoleTitle: string | null;
}

export async function listScouts(): Promise<{ sequences: Scout[] }> {
  return jsonFetch("recruiter/sequences");
}

export async function createScout(input: { name: string; roleTitle: string; brief: string; requirements?: string }): Promise<{ sequence: Scout }> {
  return jsonFetch("recruiter/sequences", { method: "POST", body: JSON.stringify(input) });
}

export async function seedSampleScout(): Promise<{ sequence: Scout; alreadyExisted: boolean }> {
  return jsonFetch("recruiter/sequences/seed", { method: "POST", body: JSON.stringify({}) });
}

export async function getScout(id: number): Promise<{ sequence: Scout }> {
  return jsonFetch(`recruiter/sequences/${id}`);
}

export async function updateScout(id: number, input: Partial<{ name: string; roleTitle: string; brief: string; requirements: string | null; status: ScoutStatus }>): Promise<{ sequence: Scout }> {
  return jsonFetch(`recruiter/sequences/${id}`, { method: "PATCH", body: JSON.stringify(input) });
}

export async function deleteScout(id: number): Promise<{ deleted: number }> {
  return jsonFetch(`recruiter/sequences/${id}`, { method: "DELETE" });
}

export async function getScoutWeights(id: number): Promise<{ tags: string[]; weights: Record<string, number>; note: string }> {
  return jsonFetch(`recruiter/sequences/${id}/weights`);
}

// Gilbert BEM rubric breakdown for a scout. Returns the 6-cell taxonomy,
// per-cell weights, per-tag classification, and citation/note for the UI.
export type BemCellCode = "K" | "C" | "M" | "I" | "T" | "E";
export interface ScoutBEM {
  cells: BemCellCode[];
  cellMeta: Record<BemCellCode, {
    axis: "individual" | "environment";
    dimension: "information" | "instrumentation" | "motivation";
    label: string;
    oneLiner: string;
  }>;
  cellWeights: Record<BemCellCode, number>;
  classification: Record<string, BemCellCode>;
  perCellTagCount: Record<BemCellCode, number>;
  perCellTags: Record<BemCellCode, string[]>;
  citation: string;
  note: string;
}
export async function getScoutBEM(id: number): Promise<ScoutBEM> {
  return jsonFetch(`recruiter/sequences/${id}/bem`);
}

export async function listScoutRuns(id: number): Promise<{ runs: ScoutRun[] }> {
  return jsonFetch(`recruiter/sequences/${id}/runs`);
}

export async function createScoutRun(id: number): Promise<{ run: ScoutRun }> {
  return jsonFetch(`recruiter/sequences/${id}/runs`, { method: "POST", body: JSON.stringify({}) });
}

export async function searchApolloForRun(runId: number): Promise<{ ok: boolean; candidatesFound: number; draftsCreated: number }> {
  return jsonFetch(`recruiter/runs/${runId}/search-apollo`, { method: "POST", body: JSON.stringify({}) });
}

export async function listMessages(params: { sequenceId?: number; status?: string } = {}): Promise<{ messages: ScoutMessage[] }> {
  const q = new URLSearchParams();
  if (params.sequenceId !== undefined) q.set("sequenceId", String(params.sequenceId));
  if (params.status) q.set("status", params.status);
  const qs = q.toString();
  return jsonFetch(`recruiter/messages${qs ? `?${qs}` : ""}`);
}

export async function approveAndSend(messageId: number, edits?: { subject?: string; bodyMd?: string }): Promise<{ message: ScoutMessage }> {
  return jsonFetch(`recruiter/messages/${messageId}/approve-and-send`, { method: "POST", body: JSON.stringify(edits ?? {}) });
}

// Prospect detail brief — contact info + "why chosen" matched-tag breakdown.
// Powers the Inbox detail drawer that opens when a recruiter clicks a card.
export interface ProspectBrief {
  message: {
    id: number;
    sequenceId: number;
    contactId: number;
    subject: string;
    bodyMd: string;
    status: ScoutMessageStatus;
    candidateScore: number | null;
    sentAt: string | null;
    createdAt: string;
  };
  contact: {
    id: number;
    fullName: string;
    firstName: string | null;
    lastName: string | null;
    title: string | null;
    email: string | null;
    emailConfidence: number | null;
    linkedinUrl: string | null;
    companyName: string | null;
    location: string | null;
    source: string | null;
    headline: string | null;
    summary: string | null;
  } | null;
  scout: {
    id: number;
    name: string;
    roleTitle: string;
    brief: string;
    requirements: string | null;
  } | null;
  scoring: {
    matchedTags: { tag: string; weight: number }[];
    matchedCount: number;
    candidateTagCount: number;
    scoutTagCount: number;
    liveScore: number;
    storedScore: number | null;
  };
}
export async function getMessageBrief(messageId: number): Promise<ProspectBrief> {
  return jsonFetch(`recruiter/messages/${messageId}/brief`);
}

export interface RevealEmailsResult {
  checked: number;
  revealed: number;
  stillMissing: number;
  remaining: number;
  capped: boolean;
  /** Non-null if Apollo returned 401/403 (bad/expired API key) — surfaces
   *  systemic failure at the top level so the UI can present it loudly
   *  rather than burying it in errorSamples. */
  fatalError?: string | null;
  errorSamples?: { contactId: number; reason: string }[];
}
export async function revealSequenceEmails(sequenceId: number): Promise<RevealEmailsResult> {
  return jsonFetch(`recruiter/sequences/${sequenceId}/reveal-emails`, { method: "POST", body: JSON.stringify({}) });
}

export async function submitFeedback(input: { sequenceId: number; contactId: number; runId?: number | null; signal: "accept" | "reject" | "skip" | "reply"; reason?: string | null }): Promise<{ feedback: unknown; weights: Record<string, number> }> {
  return jsonFetch("recruiter/feedback", { method: "POST", body: JSON.stringify(input) });
}

export interface ActivePrompt {
  status: "active" | "scaffold";
  statusMessage: string;
  modelCascade: Array<{ provider: string; role: "primary" | "fallback"; reason: string }>;
  draftCapPerRun: number;
  perCallTimeoutMs: number;
  rules: Array<{ n: number; title: string; source: string; oneLiner: string }>;
  systemPrompt: string;
  note: string;
}

export async function fetchActivePrompt(): Promise<ActivePrompt> {
  return jsonFetch("recruiter/active-prompt");
}
