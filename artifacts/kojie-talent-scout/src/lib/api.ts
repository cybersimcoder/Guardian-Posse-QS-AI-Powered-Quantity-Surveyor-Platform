import { getRecruitingSessionId } from "./recruitingApi";
import { authHeaders } from "./auth";
import { withResumeUploadDeadline } from "./resumeUploadDeadline";
import type { CandidateBridgeInput, CrmCandidate, CrmCandidateDetail, VaultResumeMetadata, VaultResumeMetadataUpdate, VaultResumeDeletion } from "@workspace/api-client-react";

export function bridgeCandidateToCrm(input: CandidateBridgeInput): Promise<CrmCandidate> {
  return jsonFetch("recruiter/crm-candidates", { method: "POST", body: JSON.stringify(input) });
}
export function getCandidateCrmHistory(id: number, beforeEventId?: number): Promise<CrmCandidateDetail> {
  return jsonFetch(`crm/candidates/${id}${beforeEventId ? `?beforeEventId=${beforeEventId}` : ""}`);
}
export async function getCandidateCrmLink(contactId: number): Promise<CrmCandidate | null> {
  const result = await jsonFetch(`recruiter/crm-candidates/${contactId}`);
  return result.candidate;
}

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
  // requireAuth on the server expects a Bearer JWT (issued by /api/auth/clerk-exchange
  // at sign-in and stored in localStorage as kojie_ts_token). Include it on
  // every request so all protected routes authenticate correctly. Cookie
  // credentials are still sent (for any future cookie-based flows).
  const res = await fetch(`${API_BASE}${path}`, {
    ...init,
    credentials: init.credentials ?? "include",
    headers: {
      "Content-Type": "application/json",
      "X-Recruiting-Session": getRecruitingSessionId(),
      ...authHeaders(),
      ...(init.headers ?? {}),
    },
  });
  let body: any = null;
  try { body = await res.json(); } catch { /* non-json */ }
  if (!res.ok) {
    // Prefer `message` (human-readable) over `error` (machine code) so
    // toasts surface explanations like "Contact has 3 sent/received
    // message(s); cannot delete." instead of bare codes like
    // "has_live_correspondence". Falls back to the code, then to a
    // generic status string.
    const msg = body?.message ?? (typeof body?.detail === "string"
      ? `${body?.error ?? "Request failed"}: ${body.detail}`
      : body?.error ?? `Request failed (${res.status})`);
    throw Object.assign(new Error(msg), { code: body?.error, status: res.status });
  }
  return body;
}

export interface OutreachReview {
  id: number;
  message_id: number;
  requester_email: string;
  reviewer_email: string;
  status: "pending" | "approved" | "rejected";
  is_current: boolean;
  subject: string;
  bodyMd: string;
  candidateName: string | null;
  requested_at: string;
  decided_at: string | null;
  decision_note: string | null;
}

export interface OutreachDraft {
  messageId: number;
  subject: string;
  bodyMd: string;
  candidateName: string | null;
  draftStatus: string;
}

export async function listOutreachReviews(): Promise<{ reviews: OutreachReview[], drafts: OutreachDraft[] }> {
  return jsonFetch("recruiting/outreach-reviews");
}

export async function listOutreachReviewQueue(): Promise<{ reviews: OutreachReview[] }> {
  return jsonFetch("recruiting/outreach-reviews/queue");
}

export async function requestOutreachReview(messageId: number, reviewerEmail: string): Promise<{ review: OutreachReview }> {
  return jsonFetch("recruiting/outreach-reviews/request-review", {
    method: "POST",
    body: JSON.stringify({ messageId, reviewerEmail })
  });
}

export async function decideOutreachReview(id: number, decision: "approve" | "reject", note?: string): Promise<{ review: OutreachReview }> {
  return jsonFetch(`recruiting/outreach-reviews/${id}/decision`, {
    method: "POST",
    body: JSON.stringify({ decision, note })
  });
}

// ── Resume intelligence ────────────────────────────────────────────────────
export interface ParsedResume {
  fullName: string | null;
  firstName: string | null;
  lastName: string | null;
  email: string | null;
  phone: string | null;
  linkedinUrl: string | null;
  location: string | null;
  currentTitle: string | null;
  currentCompany: string | null;
  totalYears: number | null;
  summary: string | null;
  skills: string[];
  experience: Array<{ company: string | null; title: string | null; start: string | null; end: string | null; bullets: string[] }>;
  education: Array<{ school: string | null; degree: string | null; year: string | null }>;
  certifications: string[];
}

export interface ResumeRecord {
  id: number;
  scoutId: number | null;
  contactId: number | null;
  filename: string;
  fitScore: number | null;
  fitBreakdown: { matched: string[]; missing: string[]; extra: string[]; baseScore?: number; boost?: number; signals?: string[] } | null;
  parsed: ParsedResume | null;
  outboundDraft: {
    email?: { subject: string; body: string };
    callOpener?: string;
    candidateInterest?: { fastTrack?: boolean; at?: string };
  } | null;
  createdAt: string;
}

export async function uploadScoutResume(
  scoutId: number | null,
  file: File,
  contactId?: number,
  options: { signal?: AbortSignal } = {},
): Promise<{ resume: ResumeRecord; contactId: number | null }> {
  // Pin authorization before asynchronous file reading. A sign-in change
  // during encoding must never send this candidate's bytes as the new owner.
  const headers = {
    "X-Recruiting-Session": getRecruitingSessionId(),
    Authorization: "",
    ...authHeaders(),
  };
  return withResumeUploadDeadline(async signal => {
  const checkCancelled = () => {
    if (signal.aborted) throw new DOMException("Upload canceled", "AbortError");
  };
  checkCancelled();
  const buf = await file.arrayBuffer();
  checkCancelled();
  // Base64-encode in chunks to avoid call-stack overflow on big PDFs.
  let binary = "";
  const bytes = new Uint8Array(buf);
  const chunk = 0x8000;
  for (let i = 0; i < bytes.length; i += chunk) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunk));
  }
  const content = btoa(binary);
  checkCancelled();
  const result = await jsonFetch(scoutId === null ? "recruiting/resumes" : `recruiting/scouts/${scoutId}/resume`, {
    method: "POST",
    headers,
    credentials: "omit",
    signal,
    body: JSON.stringify({ filename: file.name, mimeType: file.type, content, contactId }),
  });
  if (!Number.isSafeInteger(result?.resume?.id) || result.resume.id < 1 || result.resume.scoutId !== scoutId) {
    throw new Error("Server did not confirm a saved resume for this scout. Check the saved list before retrying.");
  }
  return result;
  }, options.signal);
}

export async function listScoutResumes(scoutId: number): Promise<{ resumes: ResumeRecord[] }> {
  return jsonFetch(`recruiting/scouts/${scoutId}/resumes`);
}

export interface CandidateJobMatch {
  jobId: number;
  title: string;
  companyName: string | null;
  location: string | null;
  status: string;
  visibility: "owned" | "public";
  applyUrl: string | null;
  score: number;
  matched: string[];
  missing: string[];
}

export async function listScoutResumeJobMatches(
  scoutId: number,
  resumeId: number,
): Promise<{ matches: CandidateJobMatch[]; scannedJobs: number; truncated: boolean }> {
  return jsonFetch(`recruiting/scouts/${scoutId}/resumes/${resumeId}/job-matches`);
}

// Recompute fit + regenerate the outbound draft for a stored resume, then
// persist. draftGenerated=false means Gemini was unavailable on this attempt
// (the prior draft, if any, is kept).
export async function regenerateScoutResume(
  scoutId: number,
  resumeId: number,
): Promise<{ resume: ResumeRecord; draftGenerated: boolean }> {
  return jsonFetch(`recruiting/scouts/${scoutId}/resumes/${resumeId}/regenerate`, {
    method: "POST",
  });
}

// ── Per-user PRIMARY resume ────────────────────────────────────────────────
// Persistent across scouts. Tied to login (ownerKey on the server). A fresh
// upload selects a new primary while retaining earlier versions. This slot is for the account holder's
// own resume; recruiter-uploaded candidate resumes stay in their per-scout
// records and must never overwrite it.
export interface UserResume {
  filename: string;
  mimeType: string | null;
  sizeBytes: number | null;
  parsed: ParsedResume | null;
  createdAt: string;
  updatedAt: string;
}

async function fileToBase64(file: File): Promise<string> {
  const buf = await file.arrayBuffer();
  let binary = "";
  const bytes = new Uint8Array(buf);
  const chunk = 0x8000;
  for (let i = 0; i < bytes.length; i += chunk) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunk));
  }
  return btoa(binary);
}

export async function getMyResume(): Promise<{ resume: UserResume | null }> {
  return jsonFetch("recruiting/me/resume");
}

export async function uploadMyResume(file: File): Promise<{ resume: UserResume | null }> {
  const content = await fileToBase64(file);
  return jsonFetch("recruiting/me/resume", {
    method: "POST",
    body: JSON.stringify({ filename: file.name, mimeType: file.type, content }),
  });
}

export async function deleteMyResume(): Promise<{ ok: boolean }> {
  return jsonFetch("recruiting/me/resume", { method: "DELETE" });
}

export async function applyMyResumeToScout(
  scoutId: number,
  opts: { interested?: boolean } = {},
): Promise<{ resume: ResumeRecord; alreadyApplied?: boolean }> {
  return jsonFetch(`recruiting/me/resume/apply/${scoutId}`, {
    method: "POST",
    body: JSON.stringify({ interested: opts.interested === true }),
  });
}

// Apply-Now for one of OUR OWN postings (recruiting_jobs row). The server
// enforces dedup on (ownerKey, source='own', externalId=jobId), so calling
// this twice for the same job returns alreadySubmitted=true rather than
// erroring. Returns a structured "no_resume" error code (HTTP 404) when
// the caller hasn't uploaded a resume yet — caller flips to inline upload.
export interface OwnJobApplication {
  id: number;
  status: "queued" | "emailed" | "failed";
  jobTitle: string;
  companyName: string | null;
  emailError?: string | null;
}
export async function applyMyResumeToOwnJob(
  jobId: number,
  opts: { note?: string } = {},
): Promise<{ application: OwnJobApplication; alreadySubmitted: boolean }> {
  return jsonFetch(`recruiting/me/jobs/${jobId}/apply-own`, {
    method: "POST",
    body: JSON.stringify({ note: opts.note ?? "" }),
  });
}

// Recruiter inbox: every candidate application submitted to a posting
// THIS owner created (source='own' only — aggregated ATS submissions
// went to a third-party system, not into this inbox). One round-trip;
// caller groups by jobId for the per-posting expand UI.
export interface ReceivedApplication {
  appId: number;
  appStatus: "queued" | "emailed" | "failed";
  appCreatedAt: string;
  candidateName: string | null;
  candidateEmail: string | null;
  resumeFilename: string;
  notes: string | null;
  fitScore: number | null;
  emailError: string | null;
  jobId: number;
  jobTitle: string;
  jobLocation: string | null;
  jobStatus: string | null;
  jobModerationStatus: string | null;
}
export async function listReceivedApplications(): Promise<{ applications: ReceivedApplication[] }> {
  return jsonFetch("recruiting/me/applications/received");
}

// Reverse-match: score the caller's stored primary resume against every
// scout they can see. No DB writes, safe to call repeatedly. Returns
// candidate snapshot + ranked matches (highest fit first).
export interface ResumeScoutMatch {
  scoutId: number;
  name: string;
  roleTitle: string | null;
  status: string | null;
  orgId: number | null;
  tags: string[];
  fit: { score: number; baseScore?: number; boost?: number; signals?: string[]; matched: string[]; missing: string[]; extra: string[] };
}
export interface ResumeMatchResponse {
  candidate: {
    fullName: string | null;
    currentTitle: string | null;
    currentCompany: string | null;
    totalYears: number | null;
    topSkills: string[];
  };
  totalScouts: number;
  truncated: boolean;
  matches: ResumeScoutMatch[];
}
export async function matchMyResume(): Promise<ResumeMatchResponse> {
  return jsonFetch("recruiting/me/resume/match-scouts", { method: "POST" });
}

// Recruiter-side counterpart to matchMyResume(): rank all saved candidate
// resumes against ONE scout. Used on the ScoutDetail page so a recruiter
// who just created a new scout can instantly see which existing
// candidates in their pool already fit, without re-uploading anything.
// Scores are recomputed live from the current (improved) engine, so this
// reflects synonym expansion + title-derived tags even for resumes that
// were uploaded against the old engine.
export interface ScoutResumeMatch {
  resumeId: number;
  scoutId: number;
  contactId: number | null;
  filename: string;
  uploadedAt: string;
  candidate: {
    fullName: string | null;
    currentTitle: string | null;
    currentCompany: string | null;
    totalYears: number | null;
    topSkills: string[];
  };
  isSelfApply?: boolean;
  appliedAt?: string | null;
  fit: { score: number; baseScore?: number; boost?: number; signals?: string[]; matched: string[]; missing: string[]; extra: string[] };
}
export interface ScoutResumeMatchResponse {
  scout: { id: number; name: string; roleTitle: string | null; tags: string[] };
  totalResumes: number;
  uniqueCandidates: number;
  truncated: boolean;
  matches: ScoutResumeMatch[];
}
export async function matchScoutResumes(scoutId: number): Promise<ScoutResumeMatchResponse> {
  return jsonFetch(`recruiting/scouts/${scoutId}/match-resumes`);
}

// ── Job-board match + apply (candidate-facing, nuclear-only) ──────────────
// Reverse-direction surface #2: instead of matching the caller's resume
// against in-house scouts, we match it against real public job-board
// postings (USAJobs + Adzuna + Jooble). Strictly nuclear-domain — see
// services/resumeJobMatcher.ts NUCLEAR_DOMAIN_ALLOWLIST. If the resume
// doesn't hit the allowlist we get back outOfDomain=true with no matches.
//
// Each match carries an HMAC-signed `jobKey` we must echo back to /submit;
// the server uses it to verify (a) we issued the pairing, (b) it's for
// this owner, (c) the applyUrl hasn't been tampered. Without that gate
// /submit would be an open-relay primitive — anyone could POST an
// arbitrary URL and have us email it.
export interface JobMatchSafety {
  verdict: "safe" | "suspicious" | "blocked";
  reason: string;
  source: "heuristic" | "llm" | "skipped";
  heuristicHits: string[];
}
export interface JobBoardMatch {
  jobKey: string;
  source: "usajobs" | "adzuna" | "jooble";
  externalId: string;
  title: string;
  companyName: string | null;
  location: string | null;
  applyUrl: string;
  postedAt: string | null;
  descriptionSnippet: string | null;
  fit: { score: number; matched: string[]; missing: string[] };
}
export interface JobMatchResponse {
  candidate: {
    fullName: string | null;
    currentTitle: string | null;
    currentCompany: string | null;
    totalYears: number | null;
  };
  safety: JobMatchSafety;
  outOfDomain: boolean;
  outOfDomainReason?: string | null;
  queries: string[];
  sourcesAttempted: Array<{ source: string; ok: boolean; count: number; error?: string }>;
  matches: JobBoardMatch[];
}
export async function matchMyResumeJobs(): Promise<JobMatchResponse> {
  return jsonFetch("recruiting/me/resume/job-matches", { method: "POST" });
}

export interface JobApplicationRow {
  id: number;
  source: string;
  externalId: string;
  jobTitle: string;
  companyName: string | null;
  location: string | null;
  applyUrl: string;
  fitScore: number | null;
  status: "queued" | "emailed" | "failed";
  emailMessageId: string | null;
  emailError: string | null;
  createdAt: string;
}
export interface SubmitJobResponse {
  application: JobApplicationRow;
  alreadySubmitted: boolean;
}
export async function submitMyResumeForJob(
  match: JobBoardMatch,
  note?: string,
): Promise<SubmitJobResponse> {
  return jsonFetch(`recruiting/me/resume/job-matches/${encodeURIComponent(match.jobKey)}/submit`, {
    method: "POST",
    body: JSON.stringify({
      jobTitle: match.title,
      companyName: match.companyName,
      location: match.location,
      fitScore: match.fit.score,
      note: note ?? null,
    }),
  });
}

// ── Resume Vault ───────────────────────────────────────────────────────────
// Unified, owner-scoped search across every stored resume surface (per-scout
// candidate uploads, the operator's primary resume, candidate job-board
// applications). Solves "the candidate says they sent us a resume" — search by
// name, email, phone, skills, filename, company, job title, or full text and
// pull the record up instantly. Empty q returns the most recent (browse mode).
export type VaultSource = "scout" | "primary" | "application";
export interface VaultResult {
  key: string;
  source: VaultSource;
  id: number | string;
  candidateName: string | null;
  email: string | null;
  phone: string | null;
  filename: string;
  skills: string[];
  context: string;
  scoutId: number | null;
  fitScore: number | null;
  createdAt: string;
  snippet: string | null;
  isSelfApply?: boolean;
  contactId?: number | null;
  pipeline?: import("./scout-workspace-api").PipelineFact[];
}
export async function searchVault(q: string, skillsOnly = false): Promise<{ query: string; total: number; results: VaultResult[] }> {
  const params = new URLSearchParams();
  if (q.trim()) params.set("q", q.trim());
  if (skillsOnly) params.set("skillsOnly", "true");
  const qs = params.toString() ? `?${params.toString()}` : "";
  return jsonFetch(`recruiting/vault/search${qs}`);
}

export interface VaultRecord {
  source: VaultSource;
  id: number | string;
  filename: string;
  mimeType: string | null;
  parsed: ParsedResume | null;
  extractedText: string | null;
  fitScore: number | null;
  fitBreakdown: { matched: string[]; missing: string[]; extra: string[] } | null;
  scoutId: number | null;
  scoutName?: string | null;
  scoutRole?: string | null;
  context: string;
  candidateName?: string | null;
  email?: string | null;
  applyUrl?: string | null;
  jobTitle?: string | null;
  companyName?: string | null;
  notes?: string | null;
  vaultNotes?: string | null;
  status?: string | null;
  // For application records, reflects snapshot presence even if integrity
  // validation fails; it is used to keep owner-authorized removal available.
  hasRetainedResume?: boolean;
  createdAt: string;
}
export async function getVaultResume(source: VaultSource, id: number | string): Promise<{ record: VaultRecord }> {
  return jsonFetch(`recruiting/vault/resume/${source}/${encodeURIComponent(String(id))}`);
}

export type { VaultResumeMetadata, VaultResumeMetadataUpdate, VaultResumeDeletion };
const vaultPath = (source: VaultSource, id: number | string) =>
  `recruiting/vault/resume/${source}/${encodeURIComponent(String(id))}`;
export async function getVaultResumeMetadata(source: VaultSource, id: number | string): Promise<{ metadata: VaultResumeMetadata }> {
  return jsonFetch(`${vaultPath(source, id)}/metadata`);
}
export async function updateVaultResumeMetadata(source: VaultSource, id: number | string, input: VaultResumeMetadataUpdate): Promise<{ metadata: VaultResumeMetadata }> {
  return jsonFetch(`${vaultPath(source, id)}/metadata`, { method: "PATCH", body: JSON.stringify(input) });
}
export async function deleteVaultResume(source: VaultSource, id: number | string): Promise<VaultResumeDeletion> {
  return jsonFetch(vaultPath(source, id), { method: "DELETE" });
}

export async function retainVaultApplicationResume(id: number | string, source: "scout" | "primary", resumeId: number | string) {
  return jsonFetch(`recruiting/vault/resume/application/${encodeURIComponent(String(id))}/document`, {
    method: "POST", body: JSON.stringify({ source, resumeId, consent: true }),
  });
}

export async function removeVaultApplicationResume(id: number | string) {
  return jsonFetch(`recruiting/vault/resume/application/${encodeURIComponent(String(id))}/document`, { method: "DELETE" });
}

export interface VaultJobMatchResponse {
  available: boolean;
  unavailableReason?: string;
  matches: CandidateJobMatch[];
  scannedJobs: number;
  truncated: boolean;
}

export async function matchVaultResumeJobs(
  source: VaultSource,
  id: number | string,
): Promise<VaultJobMatchResponse> {
  return jsonFetch(`recruiting/vault/resume/${source}/${encodeURIComponent(String(id))}/job-matches`);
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
  performanceDescriptionJson?: PerformanceDescription | null;
  // Professional vertical (e.g. "nuclear", "medical"). Backed by a free-form
  // text column; the Scouts page groups/filters on it. Legacy rows backfill
  // to "nuclear" via the boot-time migration.
  vertical: string;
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
  | "draft" | "approved" | "sent" | "failed" | "cancelled" | "bounced" | "replied" | "inbound"
  // ExPerT must-gate: candidates failing a hard-must qualification land here
  // (failureReason starts with "missing_must:") so the inbox can surface
  // who got filtered without ever drafting outreach.
  | "rejected";

// Reply-triage intent taxonomy — mirrors INTENT_LABELS in
// services/llmReplyTriage.ts. Kept in lock-step so adding a new label
// is a single source of truth.
export type IntentLabel =
  | "interested" | "not_interested" | "out_of_office"
  | "referral"   | "question"       | "other";

// Per-message inline preview score (cheap signal-tag overlap against the
// scout's Desired qualifications). Server-computed in /recruiter/messages
// so the Inbox can render a pre-interview ranking without N+1 calls.
export interface DesiredPreview {
  hitWeight: number;
  maxWeight: number;
  pct: number;       // 0..100
  hits: number[];    // qualification IDs that fired
  misses: number[];  // qualification IDs whose detector did NOT fire
}

export interface ScoutMessage {
  id: number;
  sequenceId: number;
  contactId: number | null;
  runId: number | null;
  followupOfId: number | null;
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
  failureReason?: string | null;
  missingMustsJson?: { id: number; outputNoun: string }[] | null;
  createdAt: string;
  // Reply triage (inbound only — null for drafts/sent/etc).
  intentLabel?: IntentLabel | null;
  intentConfidence?: number | null;
  intentRationale?: string | null;
  suggestedReplyMd?: string | null;
  triagedAt?: string | null;
  // Joined-on-server fields (server side adds these via leftJoin so the UI
  // can render candidate cards without N+1 roundtrips).
  contactFullName: string | null;
  contactEmail: string | null;
  contactTitle: string | null;
  contactCompanyName: string | null;
  scoutName: string | null;
  scoutRoleTitle: string | null;
  // Channel compliance (Phase 1). `contactEmailStatus` reflects the result
  // of the ingestion-time validator; `contactSuppressed` is true when the
  // contact's email is on the suppression ledger (unsubscribed/bounced).
  // The Send button is disabled when either signal is unsendable.
  contactEmailStatus?: "valid" | "invalid_syntax" | "invalid_domain" | "low_confidence" | "unknown" | null;
  contactPhoneE164?: string | null;
  contactSmsConsentAt?: string | null;
  contactSuppressed?: boolean;
  previewDesired?: DesiredPreview | null;
}

// Manually re-trigger reply triage on a single inbound message. Used when
// the auto triage in recruiterMailScheduler.ts failed (rate limit, etc.) or
// when the operator wants to refresh after editing the scout brief.
export async function triageMessage(messageId: number): Promise<{
  messageId: number; intent: IntentLabel;
  confidence: number; rationale: string;
  suggestedReplyMd: string; triagedAt: string;
}> {
  return jsonFetch(`recruiter/messages/${messageId}/triage`, { method: "POST", body: JSON.stringify({}) });
}

export async function listScouts(): Promise<{ sequences: Scout[] }> {
  return jsonFetch("recruiter/sequences");
}

export interface DailyActionBrief {
  businessDate: string;
  generatedAt: string;
  counts: { tracked: number; overdue: number; replies: number; drafts: number };
  proposals: Array<{
    id: string;
    kind: "draft" | "followup" | "screen" | "new" | "advance";
    contactId: number;
    candidateName: string;
    roleTitle: string | null;
    action: string;
    dueAt: string;
    draftMessageId?: number;
    scoutId?: number;
  }>;
  proposalsLimited: boolean;
  truncated: boolean;
}

export async function getDailyActionBrief(): Promise<DailyActionBrief> {
  return jsonFetch("recruiting/agent/daily-brief");
}

export async function createScout(input: { name: string; roleTitle: string; brief: string; requirements?: string; vertical?: string }): Promise<{ sequence: Scout }> {
  return jsonFetch("recruiter/sequences", { method: "POST", body: JSON.stringify(input) });
}

export async function seedSampleScout(): Promise<{ sequence: Scout; alreadyExisted: boolean }> {
  return jsonFetch("recruiter/sequences/seed", { method: "POST", body: JSON.stringify({}) });
}

export async function getScout(id: number): Promise<{ sequence: Scout }> {
  return jsonFetch(`recruiter/sequences/${id}`);
}

export async function updateScout(id: number, input: Partial<{ name: string; roleTitle: string; brief: string; requirements: string | null; status: ScoutStatus; vertical: string }>): Promise<{ sequence: Scout }> {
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

export async function listMessages(params: { sequenceId?: number; status?: string; offset?: number; beforeId?: number; limit?: number } = {}): Promise<{ messages: ScoutMessage[]; hasMore: boolean }> {
  const q = new URLSearchParams();
  if (params.sequenceId !== undefined) q.set("sequenceId", String(params.sequenceId));
  if (params.status) q.set("status", params.status);
  if (params.offset !== undefined) q.set("offset", String(params.offset));
  if (params.beforeId !== undefined) q.set("beforeId", String(params.beforeId));
  if (params.limit !== undefined) q.set("limit", String(params.limit));
  const qs = q.toString();
  return jsonFetch(`recruiter/messages${qs ? `?${qs}` : ""}`);
}

// Walk the server's bounded pages for the scout-specific Found workspace.
// Never silently present the newest 200 as the complete candidate history.
export async function listAllMessages(sequenceId?: number): Promise<ScoutMessage[]> {
  const all: ScoutMessage[] = [];
  let beforeId: number | undefined;
  for (let page = 0; page < 100; page++) {
    const result = await listMessages({ sequenceId, beforeId, limit: 200 });
    all.push(...result.messages);
    if (!result.hasMore) return all;
    const lastId = result.messages.at(-1)?.id;
    if (!lastId || (beforeId !== undefined && lastId >= beforeId)) {
      throw new Error("Candidate pagination failed to advance.");
    }
    beforeId = lastId;
  }
  throw new Error("More than 20,000 messages. Narrow the view or contact support.");
}

export function listAllScoutMessages(sequenceId: number): Promise<ScoutMessage[]> {
  return listAllMessages(sequenceId);
}

export async function approveAndSend(messageId: number, edits?: { subject?: string; bodyMd?: string }): Promise<{ message: ScoutMessage }> {
  return jsonFetch(`recruiter/messages/${messageId}/approve-and-send`, { method: "POST", body: JSON.stringify(edits ?? {}) });
}

// Send a reply to an inbound conversation, threaded into the same Gmail thread.
// `bodyMd` defaults server-side to the LLM `suggestedReplyMd` when omitted, but
// the UI always sends the recruiter's edited draft. Same compliance gates as
// approveAndSend (valid email + suppression). Returns the new outbound row.
export async function sendReply(messageId: number, edits?: { subject?: string; bodyMd?: string }): Promise<{ message: ScoutMessage }> {
  return jsonFetch(`recruiter/messages/${messageId}/send-reply`, { method: "POST", body: JSON.stringify(edits ?? {}) });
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
    selfReportedDemographicsJson: SelfReportedDemographics | null;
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
    depthBoost: number;
    depthSignals: string[];
  };
}
export async function getMessageBrief(messageId: number): Promise<ProspectBrief> {
  return jsonFetch(`recruiter/messages/${messageId}/brief`);
}

// Patch a contact record. Powers the editable Contact card in the Inbox
// prospect drawer — recruiters fix typos in email, swap a stale LinkedIn URL,
// correct title/company after a candidate moves, etc. Server-side route
// (/recruiting/contacts/:id PATCH) strips ownerEmail and scopes the update
// by owner so cross-account writes are impossible.
export interface ContactPatch {
  fullName?: string;
  firstName?: string | null;
  lastName?: string | null;
  title?: string | null;
  email?: string | null;
  emailConfidence?: number | null;
  linkedinUrl?: string | null;
  companyName?: string | null;
  location?: string | null;
  headline?: string | null;
  summary?: string | null;
  // Sovereign144 / LL144 self-reported demographics. Optional and free-
  // form so the deploying employer owns the category vocabulary — the
  // intake form on the prospect drawer offers EEO-1 short codes by
  // default but accepts whatever the contact wants to record.
  selfReportedDemographicsJson?: SelfReportedDemographics | null;
}
export interface SelfReportedDemographics {
  sex?: string | null;
  race?: string | null;
  ethnicity?: string | null;
  group_override?: string | null;
  prefer_not_to_say?: boolean;
}
export async function updateContact(contactId: number, patch: ContactPatch): Promise<unknown> {
  return jsonFetch(`recruiting/contacts/${contactId}`, {
    method: "PATCH",
    body: JSON.stringify(patch),
  });
}

// Hard-delete an owner-scoped contact. Server refuses (409) if any
// sent/replied/inbound/bounced message exists or if the contact has
// call history — those rows are audit-relevant. Cascades wipe drafts,
// feedback, interview sessions, pipeline, and mood-board rows.
export async function deleteContact(contactId: number): Promise<{ ok: true; deletedId: number }> {
  return jsonFetch(`recruiting/contacts/${contactId}`, { method: "DELETE" }) as Promise<{ ok: true; deletedId: number }>;
}

// ── Sovereign144 — bias audit + Platt calibration ──────────────────────────
export interface BiasAuditGroupCount { n: number; selected: number }
export interface BiasAuditReport {
  stage: string;
  selectionRates: Record<string, number | null>;
  impact: {
    referenceGroup: string | null;
    referenceRate: number | null;
    worstRatio: number | null;
    perGroup: Record<string, { ratio: number | null; flagged: boolean; smallSample: boolean }>;
  };
  sensitivity: Record<string, { additionalSelectionsToClearFourFifths: number | null; smallSample: boolean }>;
  averageScore: Record<string, { mean: number | null; n: number }>;
  fishersExact: { pValue: number | null; note?: string } | null;
  counts: Record<string, BiasAuditGroupCount>;
  notes: string[];
}
export interface BiasAuditResponse {
  generatedAt: string;
  windowDays: number;
  sequenceId: number | null;
  cohort: {
    poolSize: number;
    contactedSize: number;
    interviewedSize: number;
    definition: Record<string, string>;
  };
  citations: { ll144: string; uniformGuidelines: string };
  reports: { contacted: BiasAuditReport; interviewed: BiasAuditReport };
}
export async function getBiasAudit(opts: { windowDays?: number; sequenceId?: number | null } = {}): Promise<BiasAuditResponse> {
  const qs = new URLSearchParams();
  if (opts.windowDays) qs.set("windowDays", String(opts.windowDays));
  if (opts.sequenceId != null) qs.set("sequenceId", String(opts.sequenceId));
  return jsonFetch(`recruiter/bias-audit${qs.toString() ? `?${qs.toString()}` : ""}`);
}

export interface PlattFit {
  A: number; B: number; n: number; positives: number;
  scoreMin: number; scoreMax: number;
  trustworthy: boolean; trainLogLoss: number | null;
  fittedAt?: string;
}
export interface CalibrationResponse {
  sequenceId: number;
  fit: PlattFit | null;
  curve: Array<{ score: number; p: number }> | null;
  eligibleSamples: { n: number; positives: number };
  notes: { source: string; method: string; threshold: string };
}
export async function getCalibration(sequenceId: number): Promise<CalibrationResponse> {
  return jsonFetch(`recruiter/sequences/${sequenceId}/calibration`);
}

// ── Truth Sequence — Cohort Fitness Ω (Invention #10) ────────────────────────

export interface CohortFitnessContribution {
  sentAt: string;
  replied: boolean;
  r: number;
  phi_w: number;
  psi_b: number;
  delta_a: number;
  contribution: number;
}

export interface CohortFitnessResult {
  sequenceId: number;
  omega: number;
  n: number;
  replied: number;
  phi_w_sequence: number;
  r_mean_replied: number | null;
  psi_b_default: number;
  contributions: CohortFitnessContribution[];
  interpretation: string;
  computedAt: string;
}

export async function getCohortFitness(sequenceId: number): Promise<CohortFitnessResult> {
  return jsonFetch(`recruiter/sequences/${sequenceId}/cohort-fitness`);
}
export async function runCalibrate(sequenceId: number): Promise<CalibrationResponse & {
  sampleProbe: { at25: number; at50: number; at75: number };
}> {
  return jsonFetch(`recruiter/sequences/${sequenceId}/calibrate`, { method: "POST", body: "{}" });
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

// One row in the Learning ledger — a single accept/reject/skip/reply event,
// joined to the contact and scout it shaped. Mirrors the read-only
// GET /recruiter/feedback/recent endpoint.
export interface FeedbackEvent {
  id: number;
  signal: "accept" | "reject" | "skip" | "reply";
  reason: string | null;
  weightDeltaJson: Record<string, number>;
  createdAt: string;
  sequenceId: number;
  scoutName: string | null;
  scoutVertical: string | null;
  contactName: string | null;
  contactTitle: string | null;
  contactCompany: string | null;
}

export async function fetchRecentFeedback(limit = 30): Promise<FeedbackEvent[]> {
  const r: { events: FeedbackEvent[] } = await jsonFetch(`recruiter/feedback/recent?limit=${limit}`);
  return r.events;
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

// ── ExPerT Selection Layer ───────────────────────────────────────────────────
// Performance Description, Selection Criteria (Must/Desired qualifications),
// forced-choice weight matrix, and Structured Interview Kit. All endpoints
// are admin-gated server-side. See artifacts/api-server/src/routes/
// recruiter-selection.ts for the request/response contracts.

export interface PerformanceDescription {
  workRelationships: { supervisors: string; subordinates: string; customers: string };
  conditions: {
    careerPath: string; workNature: string; schedule: string;
    tools: string; environment: string;
    security: string; salary: string; benefits: string;
  };
}
export const EMPTY_PERF_DESC: PerformanceDescription = {
  workRelationships: { supervisors: "", subordinates: "", customers: "" },
  conditions: {
    careerPath: "", workNature: "", schedule: "",
    tools: "", environment: "",
    security: "", salary: "", benefits: "",
  },
};

export async function updatePerformanceDescription(
  sequenceId: number, payload: PerformanceDescription,
): Promise<{ ok: true; performanceDescription: PerformanceDescription }> {
  return jsonFetch(`recruiter/sequences/${sequenceId}/performance-description`, {
    method: "PATCH", body: JSON.stringify(payload),
  });
}

// Field names mirror the DB schema verbatim (timePct, criteriaCategoriesJson,
// criteriaText) so wire format ↔ DB ↔ UI all use the same vocabulary.
export interface Accomplishment {
  id: number;
  sequenceId: number;
  name: string;
  timePct: number | null;
  criteriaCategoriesJson: string[];
  criteriaText: string | null;
  orderIdx: number;
  createdAt: string;
  updatedAt: string;
}
export async function listAccomplishments(sequenceId: number): Promise<{ accomplishments: Accomplishment[] }> {
  return jsonFetch(`recruiter/sequences/${sequenceId}/accomplishments`);
}
export async function createAccomplishment(
  sequenceId: number,
  input: { name: string; timePct?: number | null; criteriaCategories?: string[]; criteriaText?: string | null; orderIdx?: number },
): Promise<{ accomplishment: Accomplishment }> {
  return jsonFetch(`recruiter/sequences/${sequenceId}/accomplishments`, {
    method: "POST", body: JSON.stringify(input),
  });
}
export async function updateAccomplishment(
  id: number,
  patch: Partial<{ name: string; timePct: number | null; criteriaCategories: string[]; criteriaText: string | null; orderIdx: number }>,
): Promise<{ accomplishment: Accomplishment }> {
  return jsonFetch(`recruiter/accomplishments/${id}`, { method: "PATCH", body: JSON.stringify(patch) });
}
export async function deleteAccomplishment(id: number): Promise<{ ok: true }> {
  return jsonFetch(`recruiter/accomplishments/${id}`, { method: "DELETE" });
}

export type QualKind = "must" | "desired";
export type BemCellCode4 = "K" | "C" | "M" | "I" | "T" | "E";
export interface Qualification {
  id: number;
  sequenceId: number;
  accomplishmentId: number | null;
  kind: QualKind;
  outputNoun: string;
  proficiency: string | null;
  bemCell: BemCellCode4 | null;
  signalPattern: string | null;
  weight: number;
  orderIdx: number;
  createdAt: string;
  updatedAt: string;
}
export async function listQualifications(sequenceId: number): Promise<{ qualifications: Qualification[] }> {
  return jsonFetch(`recruiter/sequences/${sequenceId}/qualifications`);
}
export async function createQualification(
  sequenceId: number,
  input: {
    kind: QualKind; outputNoun: string;
    proficiency?: string | null; bemCell?: BemCellCode4 | null;
    signalPattern?: string | null; weight?: number;
    accomplishmentId?: number | null; orderIdx?: number;
  },
): Promise<{ qualification: Qualification }> {
  return jsonFetch(`recruiter/sequences/${sequenceId}/qualifications`, {
    method: "POST", body: JSON.stringify(input),
  });
}
export async function updateQualification(
  id: number, patch: Partial<{
    kind: QualKind; outputNoun: string;
    proficiency: string | null; bemCell: BemCellCode4 | null;
    signalPattern: string | null; weight: number; orderIdx: number;
  }>,
): Promise<{ qualification: Qualification }> {
  return jsonFetch(`recruiter/qualifications/${id}`, { method: "PATCH", body: JSON.stringify(patch) });
}
export async function deleteQualification(id: number): Promise<{ ok: true }> {
  return jsonFetch(`recruiter/qualifications/${id}`, { method: "DELETE" });
}

// ── Auto-fill Performance Description from JD ───────────────────────────────
// LLM proposal surface. The server NEVER writes to the DB from this call —
// the client renders the proposal in a dialog and the operator explicitly
// applies the items they want via the existing create endpoints.
export interface AutoQualProposal {
  kind: QualKind;
  outputNoun: string;
  signalPattern: string;
  proficiency: string;
  rationale: string;
}
export interface AutoPerfDescProposal {
  accomplishments: { name: string; timePct: number; rationale: string }[];
  workRelationships: PerformanceDescription["workRelationships"];
  conditions: PerformanceDescription["conditions"];
  qualifications: AutoQualProposal[];
}
export async function autoProposePerfDesc(sequenceId: number): Promise<{
  sequenceId: number; proposal: AutoPerfDescProposal;
}> {
  return jsonFetch(`recruiter/sequences/${sequenceId}/auto-perf-desc`, {
    method: "POST", body: JSON.stringify({}),
  });
}

// Suggest additional Must / Desired qualifications grounded in the scout's
// current Performance Description. Pure proposal — caller picks which to
// apply via createQualification().
export async function autoProposeQualifications(sequenceId: number): Promise<{
  sequenceId: number; proposal: { qualifications: AutoQualProposal[] };
}> {
  return jsonFetch(`recruiter/sequences/${sequenceId}/auto-qualifications`, {
    method: "POST", body: JSON.stringify({}),
  });
}

// Suggest BARS interview questions for one qualification. Caller applies
// the chosen ones via createQuestion(qualId, …).
export interface AutoQuestionProposal {
  prompt: string;
  ratingAnchors: { score: 1 | 3 | 5; anchor: string }[];
  rationale: string;
}
export async function autoProposeQuestions(qualificationId: number): Promise<{
  qualificationId: number; proposal: { questions: AutoQuestionProposal[] };
}> {
  return jsonFetch(`recruiter/qualifications/${qualificationId}/auto-questions`, {
    method: "POST", body: JSON.stringify({}),
  });
}

// ── AI-assisted JD Writer ────────────────────────────────────────────────────
// Drafts a complete scout brief (name, role, brief, requirements) from a
// seed. Server NEVER writes to the DB — the dialog renders the proposal
// and the operator clicks "Use this" to fill the CreateScoutDialog form
// (ACORN + Create remain the gate).
export interface JdWriterProposal {
  name: string;
  roleTitle: string;
  brief: string;
  requirements: string;
  rationale: string;
  sourceTitles: string[];
}
export async function draftJdWithAi(input: {
  seedRoleTitle?: string;
  seedNotes?: string;
  seedRequirements?: string;
}): Promise<{ proposal: JdWriterProposal }> {
  return jsonFetch("recruiter/jd-writer/draft", {
    method: "POST",
    body: JSON.stringify(input),
  });
}

// Upload a JD file (PDF / DOCX / TXT / MD) and get back a finished scout-brief
// proposal. Server extracts text using the same pdf-parse + mammoth stack the
// postings parser uses, then runs the extracted text through the same
// llmJdWriter as draftJdWithAi. Caller still has to click "Use this draft"
// to populate the parent form — the upload itself never writes to the DB.
export async function draftJdFromFile(input: {
  file: File;
  seedRoleTitle?: string;
  seedRequirements?: string;
}): Promise<{ proposal: JdWriterProposal; extractedChars: number; truncated: boolean }> {
  const content = await new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const result = reader.result as string;
      // strip "data:<mime>;base64," prefix
      const comma = result.indexOf(",");
      resolve(comma >= 0 ? result.slice(comma + 1) : result);
    };
    reader.onerror = () => reject(new Error("Could not read file"));
    reader.readAsDataURL(input.file);
  });
  return jsonFetch("recruiter/jd-writer/parse-file", {
    method: "POST",
    body: JSON.stringify({
      filename: input.file.name,
      mimeType: input.file.type,
      content,
      seedRoleTitle: input.seedRoleTitle ?? "",
      seedRequirements: input.seedRequirements ?? "",
    }),
  });
}

// ── Job Posting bridge: turn JD text / file / scout brief into posting fields
// Read-only proposal surface — the dialog renders the proposal and the
// operator clicks "Use this" to fill the New Posting form. Server never
// writes to the jobs table.
export interface PostingProposal {
  title: string;
  department?: string;
  location?: string;
  workType?: "remote" | "hybrid" | "onsite";
  employmentType?: "full-time" | "contract" | "part-time";
  description: string;
  requirements: string;
  compensationMin?: number;
  compensationMax?: number;
  applyUrl?: string;
  rationale: string;
}
export async function parsePostingFromText(text: string, sourceLabel?: string): Promise<{ proposal: PostingProposal }> {
  return jsonFetch("recruiter/postings/parse-text", {
    method: "POST", body: JSON.stringify({ text, sourceLabel }),
  });
}

// Clone & Revise — take an EXISTING aggregated posting (Adzuna, USAJOBS,
// Greenhouse, …) and rewrite it for the cleared / nuclear buyer using the
// platform's Gilbert tone + W=A/B framing. Returns a PostingProposal plus
// rewrite metadata for the dialog header.
export interface ClonedPostingProposal extends PostingProposal {
  revisionNotes: string;
  signalTokens: string[];
  sourceInfo: {
    source: string;
    companyName: string | null;
    originalTitle: string;
    applyUrl: string | null;
  };
}
export async function cloneAndRevisePosting(input: {
  sourceKind: "agg";
  sourceId: number;
  targetPersona?: string;
}): Promise<{ proposal: ClonedPostingProposal }> {
  return jsonFetch("recruiter/postings/clone-revise", {
    method: "POST",
    body: JSON.stringify(input),
  });
}
export async function parsePostingFromFile(file: File): Promise<{ proposal: PostingProposal; extractedChars: number }> {
  // Read the file as base64 in the browser. Matches the envelope used by
  // /documents/parse-universal so we don't need multer or a streaming
  // upload path on the server.
  const buf = await file.arrayBuffer();
  let bin = ""; const bytes = new Uint8Array(buf);
  // Chunked to avoid the "Maximum call stack" trap for large files.
  const CHUNK = 0x8000;
  for (let i = 0; i < bytes.length; i += CHUNK) {
    bin += String.fromCharCode.apply(null, bytes.subarray(i, i + CHUNK) as unknown as number[]);
  }
  const content = btoa(bin);
  return jsonFetch("recruiter/postings/parse-file", {
    method: "POST",
    body: JSON.stringify({ filename: file.name, mimeType: file.type, content }),
  });
}
// Lightweight scout list for the "From scout" launcher — reuses the
// existing recruiter/sequences endpoint, narrows to the fields the
// posting form needs.
export interface ScoutForPosting {
  id: number; name: string; roleTitle: string; brief: string;
  requirements: string | null;
}
export async function listScoutsForPosting(): Promise<ScoutForPosting[]> {
  const r = await jsonFetch("recruiter/sequences");
  const rows = Array.isArray(r?.sequences) ? r.sequences : [];
  return rows.map((s: any) => ({
    id: Number(s.id),
    name: String(s.name ?? ""),
    roleTitle: String(s.roleTitle ?? s.role_title ?? ""),
    brief: String(s.brief ?? ""),
    requirements: s.requirements ?? null,
  }));
}

export interface ForcedChoicePair { a: number; b: number; }
export interface QualPairsResponse {
  qualifications: { id: number; outputNoun: string; weight: number }[];
  pairs: ForcedChoicePair[];
}
export async function getQualPairs(sequenceId: number): Promise<QualPairsResponse> {
  return jsonFetch(`recruiter/sequences/${sequenceId}/qualifications/pairs`);
}
export async function applyForcedChoice(
  sequenceId: number, picks: { a: number; b: number; winner: number }[],
): Promise<{ ok: true; weights: Record<string, number> }> {
  return jsonFetch(`recruiter/sequences/${sequenceId}/qualifications/forced-choice`, {
    method: "POST", body: JSON.stringify({ picks }),
  });
}

export interface InterviewQuestion {
  id: number;
  qualificationId: number;
  prompt: string;
  ratingAnchorsJson: { score: number; anchor: string }[];
  orderIdx: number;
  createdAt: string;
}
export async function listQuestions(qualificationId: number): Promise<{ questions: InterviewQuestion[] }> {
  return jsonFetch(`recruiter/qualifications/${qualificationId}/questions`);
}
export async function createQuestion(
  qualificationId: number,
  input: { prompt: string; ratingAnchors?: { score: number; anchor: string }[]; orderIdx?: number },
): Promise<{ question: InterviewQuestion }> {
  return jsonFetch(`recruiter/qualifications/${qualificationId}/questions`, {
    method: "POST", body: JSON.stringify(input),
  });
}
export async function updateQuestion(
  id: number,
  patch: Partial<{ prompt: string; ratingAnchors: { score: number; anchor: string }[]; orderIdx: number }>,
): Promise<{ question: InterviewQuestion }> {
  return jsonFetch(`recruiter/questions/${id}`, { method: "PATCH", body: JSON.stringify(patch) });
}
export async function deleteQuestion(id: number): Promise<{ ok: true }> {
  return jsonFetch(`recruiter/questions/${id}`, { method: "DELETE" });
}

export type InterviewStatus = "in_progress" | "completed" | "abandoned";
export type InterviewRecommendation = "top" | "possible" | "reject" | "other_position" | null;
export interface InterviewSession {
  id: number;
  sequenceId: number;
  contactId: number;
  messageId: number | null;
  interviewerEmail: string | null;
  status: InterviewStatus;
  recommendation: InterviewRecommendation;
  finalScore: number | null;
  notes: string | null;
  createdAt: string;
  completedAt: string | null;
}
export interface InterviewResponse {
  id: number;
  sessionId: number;
  questionId: number;
  rating: number;
  notes: string | null;
}
export interface InterviewPack {
  session: InterviewSession;
  contact: { id: number; fullName: string; title: string | null; companyName: string | null; email: string | null } | null;
  qualifications: Qualification[];
  questions: InterviewQuestion[];
  responses: InterviewResponse[];
}
export async function createInterview(input: { sequenceId: number; contactId: number; messageId?: number | null }): Promise<{ session: InterviewSession }> {
  return jsonFetch("recruiter/interviews", { method: "POST", body: JSON.stringify(input) });
}
export async function getInterview(id: number): Promise<InterviewPack> {
  return jsonFetch(`recruiter/interviews/${id}`);
}
export async function saveInterviewResponses(
  id: number, responses: { questionId: number; rating: number; notes?: string }[],
): Promise<{ ok: true; written: number }> {
  return jsonFetch(`recruiter/interviews/${id}/responses`, { method: "POST", body: JSON.stringify({ responses }) });
}
// Mirrors computeInterviewScore() in api-server/src/services/selectionScoring.ts.
// `normalized` is on a 0..100 scale (NOT 0..1) — display directly without
// further multiplication.
export interface FinalizeInterviewResult {
  session: InterviewSession;
  score: {
    raw: number;
    max: number;
    normalized: number; // 0..100
    perQualification: { qualId: number; weight: number; ratingSum: number; ratingCount: number; contribution: number }[];
    unanswered: number;
  };
}
export async function finalizeInterview(
  id: number, input: { recommendation?: "top" | "possible" | "reject" | "other_position"; notes?: string } = {},
): Promise<FinalizeInterviewResult> {
  return jsonFetch(`recruiter/interviews/${id}/finalize`, { method: "POST", body: JSON.stringify(input) });
}

export interface MissingMustsResponse {
  messageId: number;
  status: ScoutMessageStatus;
  missingMusts: { id: number; outputNoun: string }[] | null;
}
export async function getMissingMusts(messageId: number): Promise<MissingMustsResponse> {
  return jsonFetch(`recruiter/messages/${messageId}/missing-musts`);
}

// ── Mood-board card ─────────────────────────────────────────────────────────
// Fast AI candidate synthesis. Two flavours behind one endpoint:
//   • source="apollo": Gemini over Apollo enrichmentRaw, no web (~2s, free).
//   • source="web":    Gemini + Google Search grounding (~10s), with sources[].
// Optional scoutId scopes fitFlags against an active scout's must/desired quals.
export interface MoodBoardCard {
  headline: string;
  workingStyle: string;
  recentThemes: string[];
  signalHeadlines: string[];
  conversationStarters: string[];
  fitFlags: Array<{ label: string; direction: "match" | "gap" | "neutral"; note: string }>;
  sources?: Array<{ title: string; url: string }>;
}
export interface MoodBoardResponse {
  contactId: number;
  scoutId: number | null;
  source: "apollo" | "web";
  generatedAt: string;
  durationMs: number;
  card: MoodBoardCard;
}
// ── Saved jobs (per-owner bookmarks on aggregated postings) ────────────────
// Same owner key resolution as the rest of the recruiting router: signed-in
// email when present, `guest:<X-Recruiting-Session>` otherwise. So an
// anonymous visitor's saved list survives reloads but never collides with
// a real user's. emailSavedJob requires a verified email — guests get 403.
export interface SavedAggJob {
  savedId:        number;
  savedAt:        string;
  notes:          string | null;
  id:             number;
  source:         string;
  boardToken:     string | null;
  externalId:     string | null;
  title:          string;
  companyName:    string | null;
  department:     string | null;
  location:       string | null;
  workType:       string | null;
  applyUrl:       string | null;
  description:    string | null;
  raw:            any;
  fetchedAt:      string | null;
}
export async function listSavedJobs(): Promise<{ ok: true; count: number; savedJobs: SavedAggJob[] }> {
  return jsonFetch("recruiting/saved-jobs", { method: "GET" });
}
export async function saveJob(aggJobId: number, notes?: string): Promise<{ ok: true; saved: true; alreadySaved: boolean; aggJobId: number }> {
  return jsonFetch("recruiting/saved-jobs", {
    method: "POST",
    body: JSON.stringify({ aggJobId, notes }),
  });
}
export async function unsaveJob(aggJobId: number): Promise<{ ok: true; deleted: number; aggJobId: number }> {
  return jsonFetch(`recruiting/saved-jobs/${aggJobId}`, { method: "DELETE" });
}
export async function emailSavedJob(aggJobId: number): Promise<{ ok: true; sentTo: string; messageId: string }> {
  return jsonFetch(`recruiting/saved-jobs/${aggJobId}/email`, {
    method: "POST",
    body: JSON.stringify({}),
  });
}

// ── Regulatory Composition Score + Compliance Brief ──────────────────────────

export interface RegDepthTier {
  none: "none";
  surface: "surface";
  practitioner: "practitioner";
  expert: "expert";
  authority: "authority";
}
export type RegDepthTierValue = "none" | "surface" | "practitioner" | "expert" | "authority";

export interface RegulatoryResult {
  score: number;
  depth: RegDepthTierValue;
  covered: string[];
  bridged: string[];
  gaps: Array<{ id: string; label: string; weight: number }>;
  chains: Array<{ name: string; covered: number; total: number; complete: boolean; coveredLabels: string[] }>;
}

export interface ComplianceTarget {
  id: string;
  label: string;
  shortName: string;
  disciplines: string[];
  description: string;
  typicalRoles: string[];
}

export interface ComplianceBrief {
  complianceTargetId: string;
  label: string;
  shortName: string;
  disciplineId: string;
  description: string;
  brief: string;
  requirements: string;
  keywords: string[];
  bemHints: Record<string, number>;
  typicalRoles: string[];
  requiredStandards: Array<{ id: string; label: string; weight: number }>;
  gapAnalysis: string;
}

export async function listComplianceTargets(disciplineId?: string): Promise<{ targets: ComplianceTarget[] }> {
  const qs = disciplineId ? `?disciplineId=${encodeURIComponent(disciplineId)}` : "";
  return jsonFetch(`compliance-targets${qs}`);
}

export async function generateComplianceBrief(
  complianceTargetId: string,
  disciplineId?: string,
): Promise<ComplianceBrief> {
  return jsonFetch("compliance-brief", {
    method: "POST",
    body: JSON.stringify({ complianceTargetId, disciplineId }),
  });
}

export async function computeRcs(
  tags: string[],
  disciplineId: string,
): Promise<RegulatoryResult> {
  return jsonFetch("rcs", {
    method: "POST",
    body: JSON.stringify({ tags, disciplineId }),
  });
}

export async function synthesizeMoodBoard(
  contactId: number, opts: { web?: boolean; scoutId?: number | null } = {},
): Promise<MoodBoardResponse> {
  const qs = new URLSearchParams();
  if (opts.web) qs.set("web", "true");
  if (opts.scoutId) qs.set("scoutId", String(opts.scoutId));
  const suffix = qs.toString() ? `?${qs.toString()}` : "";
  return jsonFetch(`recruiter/contacts/${contactId}/mood-board${suffix}`, { method: "POST", body: JSON.stringify({}) });
}

// ── SpiderClaw™ Agentic AI ─────────────────────────────────────────────────
export interface SpiderclawContact {
  id: number;
  fullName: string;
  title: string | null;
  companyName: string | null;
  location: string | null;
  linkedinUrl: string | null;
}

export interface SpiderclawAnalysis {
  fit_score: number;
  fit_label: string;
  web_signals: string;
  outreach_angle: string;
  risk_flags: string[];
  interview_questions: string[];
  summary: string;
  confidence: string;
}

export interface SpiderclawAnalyzeOptions {
  contactId?: number;
  profile?: {
    fullName: string;
    title?: string;
    companyName?: string;
    location?: string;
    linkedinUrl?: string;
    summary?: string;
    skills?: string[];
  };
  context?: string;
}

// ── SpiderClaw Field Deployment Status ─────────────────────────────────────
export interface FieldStatus {
  ok: boolean;
  phase: number;
  label: string;
  description: string;
  model: { ok: boolean; name: string | null; latencyMs: number | null };
  keys: { provisioned: boolean; genesisExists: boolean };
  hardware: {
    arch: string; platform: string; cpus: number;
    totalMemMb: number; freeMemMb: number; uptimeSec: number; isPi: boolean;
  };
  provider: string;
  ts: string;
}

export async function getFieldStatus(): Promise<FieldStatus> {
  return jsonFetch("spiderclaw/field/status");
}

// ── SpiderClaw Core Operations ───────────────────────────────────────────────

export interface SpiderclawPractice {
  id: string;
  name: string;
  family: string;
  status: "pass" | "partial" | "fail";
  evidence: string;
  score: number;
}

export interface SpiderclawPostureReport {
  ts: string;
  node: { hostname: string; arch: string; platform: string };
  overall: { cmmc_l2: number; nist_csf: number; soc_ii: number; composite: number };
  cmmc_families: {
    family: string; score: number; passing: number; partial: number; total: number;
    practices: SpiderclawPractice[];
  }[];
  nist_csf:  { fn: string; score: number }[];
  soc_ii:    { criterion: string; score: number }[];
  practices: SpiderclawPractice[];
  flags: {
    key_provisioned: boolean; genesis_exists: boolean; lace_exists: boolean;
    anchor_exists: boolean; enclave_offline: boolean; local_ai: boolean;
  };
}

export interface SpiderclawOpResult {
  ok: boolean;
  receipt?: string;
  message?: string;
  topologyHash?: string;
  interfaceCount?: number;
  anchorHmac?: string;
  pubKeyFingerprint?: string;
  ts?: string;
}

export interface SpiderclawVerifyResult {
  ok: boolean;
  receipt: string;
  score: number;
  checks: { name: string; pass: boolean; detail: string }[];
  ts: string;
  message: string;
}

export interface SpiderclawWorkflowResult {
  ok: boolean;
  task: string;
  output: string;
  model: string;
  usage: { prompt_tokens: number; completion_tokens: number } | null;
  provider: string;
  ts: string;
  message?: string;
}

export async function getSpiderclawPosture(): Promise<SpiderclawPostureReport> {
  return jsonFetch("spiderclaw/posture");
}

export async function pushSpiderclawPosture(): Promise<{ ok: boolean; message: string }> {
  return jsonFetch("spiderclaw/posture/push", { method: "POST" });
}

export async function runSpiderclawLace(): Promise<SpiderclawOpResult> {
  return jsonFetch("spiderclaw/lace", { method: "POST" });
}

export async function runSpiderclawAnchor(): Promise<SpiderclawOpResult> {
  return jsonFetch("spiderclaw/anchor", { method: "POST" });
}

export async function getSpiderclawVerify(): Promise<SpiderclawVerifyResult> {
  return jsonFetch("spiderclaw/verify");
}

export async function runSpiderclawWorkflow(task: string, context?: string): Promise<SpiderclawWorkflowResult> {
  return jsonFetch("spiderclaw/workflow/run", {
    method: "POST",
    body: JSON.stringify({ task, context }),
  });
}

// ── VPS³ Pipeline ─────────────────────────────────────────────────────────────

export interface SpiderclawPipelineStatus {
  ts: string;
  vps: {
    pt: { name: string; role: string; desc: string };
    in: { name: string; role: string; desc: string };
    co: { name: string; role: string; desc: string };
  };
  relay: { configured: boolean; relay_id: string | null };
  seals: { anchor_committed: boolean; key_provisioned: boolean };
  lastPull: { ts: string; records: number } | null;
  lastPush: { ts: string; records: number } | null;
  queueDepth: number;
}

export interface SpiderclawPipelineOpResult {
  ok: boolean;
  id: string;
  ts: string;
  records: number;
  detail: string;
  receiptHmac: string;
  sealHmac?: string;
  source?: string;
  dest?: string;
}

export interface SpiderclawPipelineLogEntry {
  id: string;
  ts: string;
  direction: "pull" | "push";
  source: string;
  dest: string;
  records: number;
  receiptHmac: string;
  status: "ok" | "error";
  detail: string;
}

export async function getSpiderclawPipelineStatus(): Promise<SpiderclawPipelineStatus> {
  return jsonFetch("spiderclaw/pipeline/status");
}

export async function pullSpiderclawPipeline(): Promise<SpiderclawPipelineOpResult> {
  return jsonFetch("spiderclaw/pipeline/pull", { method: "POST" });
}

export async function pushSpiderclawPipeline(): Promise<SpiderclawPipelineOpResult> {
  return jsonFetch("spiderclaw/pipeline/push", { method: "POST" });
}

export async function getSpiderclawPipelineLog(): Promise<{ log: SpiderclawPipelineLogEntry[]; count: number }> {
  return jsonFetch("spiderclaw/pipeline/log");
}

export interface SpiderclawConnectionAuth {
  method: string;
  relay_id_configured: boolean;
  relay_key_configured: boolean;
  tls: string;
  node_identity: string;
  additional_header?: string;
}

export interface SpiderclawConnectionDetail {
  lastTestedTs: string | null;
  latencyMs:    number | null;
  httpStatus:   number | null;
  reachable:    boolean | null;
  error:        string | null;
  role:         string;
  description:  string;
  direction:    string;
  data_format:  string;
  auth:         SpiderclawConnectionAuth;
  health_endpoint: string;
  intake_endpoint?: string;
  push_endpoint?:  string;
  seal_on_receive?: string;
  delivery_guarantee?: string;
}

export interface SpiderclawConnectionsResult {
  ts:   string;
  node: string;
  otcomply:       SpiderclawConnectionDetail;
  gpcybersecurity: SpiderclawConnectionDetail;
}

export interface SpiderclawConnectionTestResult {
  ok:        boolean;
  target:    "otcomply" | "gpcybersecurity";
  ts:        string;
  latencyMs: number | null;
  httpStatus: number | null;
  reachable: boolean;
  error:     string | null;
  testUrl:   string;
}

export interface SpiderclawPipelineConfig {
  pullTimeoutMs: number;
  pushTimeoutMs: number;
  retryCount:    number;
  retryDelayMs:  number;
  batchSize:     number;
}

export async function getSpiderclawConnections(): Promise<SpiderclawConnectionsResult> {
  return jsonFetch("spiderclaw/pipeline/connections");
}

export async function testSpiderclawConnection(target: "otcomply" | "gpcybersecurity"): Promise<SpiderclawConnectionTestResult> {
  return jsonFetch("spiderclaw/pipeline/test-connection", {
    method: "POST",
    body: JSON.stringify({ target }),
  });
}

export async function getSpiderclawPipelineConfig(): Promise<{ ok: boolean; config: SpiderclawPipelineConfig; defaults: SpiderclawPipelineConfig }> {
  return jsonFetch("spiderclaw/pipeline/config");
}

export async function updateSpiderclawPipelineConfig(config: Partial<SpiderclawPipelineConfig>): Promise<{ ok: boolean; config: SpiderclawPipelineConfig }> {
  return jsonFetch("spiderclaw/pipeline/config", {
    method: "PUT",
    body: JSON.stringify(config),
  });
}

export async function retrySpiderclawPush(): Promise<SpiderclawPipelineOpResult> {
  return jsonFetch("spiderclaw/pipeline/retry-push", { method: "POST" });
}

export async function spiderclawSearch(q: string): Promise<{ contacts: SpiderclawContact[] }> {
  return jsonFetch(`recruiter/spiderclaw/search?q=${encodeURIComponent(q)}`);
}

export async function spiderclawAnalyze(opts: SpiderclawAnalyzeOptions): Promise<{
  analysis: SpiderclawAnalysis;
  provider: string;
  model: string;
  profile: { fullName: string; title?: string; companyName?: string };
}> {
  return jsonFetch("recruiter/spiderclaw/analyze", {
    method: "POST",
    body: JSON.stringify(opts),
  });
}

// ── Production readiness (admin) ─────────────────────────────────────────────
export type ReadinessScope = "preview" | "published" | "native";
export type ReadinessCheckStatus = "passed" | "blocked" | "pending" | "not_applicable";
export interface RecruiterReadiness {
  scope: ReadinessScope;
  observedAt: string;
  summaryState: "blocked" | "pending" | "observations_current";
  checks: Array<{
    id: string; title: string; status: ReadinessCheckStatus; detail: string;
    nextStep: string; evidenceSource: string; checkedAt: string | null;
  }>;
  cleanup: {
    approvedScouts: number; archivedScouts: number; missingScouts: number; remainingScouts: number;
    approvedJobs: number; closedJobs: number; missingJobs: number; remainingJobs: number;
    activeOperatorScouts: number;
  };
  mailbox: {
    configured: boolean;
    authenticationStatus: "not_configured" | "not_verified" | "verified" | "failed" | "stale";
    lastCheckedAt: string | null;
  };
  limitations: string[];
}

export async function getRecruiterReadiness(): Promise<RecruiterReadiness> {
  return jsonFetch("recruiter/readiness");
}

export async function verifyRecruiterMailboxAccess(): Promise<RecruiterReadiness> {
  return jsonFetch("recruiter/readiness/mailbox-check", { method: "POST", body: JSON.stringify({}) });
}
