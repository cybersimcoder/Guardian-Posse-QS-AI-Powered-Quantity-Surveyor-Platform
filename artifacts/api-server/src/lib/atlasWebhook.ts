// YourAtlas outbound: ship finalised Twilio call transcripts to Atlas as
// contacts with the call data attached as custom fields.
//
// Why "contact, not call"
// -----------------------
// Atlas's REST API (https://apidocs.youratlas.com) is designed around Atlas
// placing its own outbound calls — there is no `POST /call` endpoint that
// would let us ingest a third-party (Twilio) call record as a first-class
// call in Atlas. The closest writable surface is the contact list:
// `POST /contactlist/contactlists` accepts a contact with arbitrary
// additional key-value properties that Atlas exposes as `{{fieldName}}`
// merge tokens. We use that to stuff transcript, AI summary, recording URL
// and call metadata onto the contact so it's all searchable in Atlas's
// Contacts view (it will NOT appear under "Calls" in Atlas — that view
// only lists calls Atlas itself placed).
//
// Design parallels with zapierWebhook.ts:
// • Fire-and-forget; never throws.
// • Host-allowlisted: refuses to send anywhere other than api.youratlas.com.
// • Disabled (no-op) when ATLAS_API_KEY is unset, so dev environments don't
//   accidentally write to the live tenant.
// • Campaign id resolution: prefer explicit ATLAS_CAMPAIGN_ID; otherwise
//   look up by name (default "Guardian Posse") via GET /campaign and cache
//   the result in-process so we don't hit the campaigns endpoint on every
//   call.

import { db } from "@workspace/db";
import { recruiterCallsTable, recruitingContactsTable } from "@workspace/db";
import { eq } from "drizzle-orm";

const API_BASE = "https://api.youratlas.com/v1/api";
const ATLAS_HOSTNAME = "api.youratlas.com";

const ENV_KEY = "ATLAS_API_KEY";
const ENV_CAMPAIGN_ID = "ATLAS_CAMPAIGN_ID";
const ENV_CAMPAIGN_NAME = "ATLAS_CAMPAIGN_NAME"; // default: "Guardian Posse"
const DEFAULT_CAMPAIGN_NAME = "Guardian Posse";

// In-process cache for the resolved campaign id so we don't issue a
// GET /campaign lookup on every transcription callback. Keyed by the
// (apiKey, campaignName) tuple — if the operator rotates the key or
// renames the campaign env var, the cache key changes and we re-resolve.
const campaignIdCache = new Map<string, string>();

function getApiKey(): string {
  return (process.env[ENV_KEY] ?? "").trim();
}

function getCampaignName(): string {
  const raw = (process.env[ENV_CAMPAIGN_NAME] ?? "").trim();
  return raw || DEFAULT_CAMPAIGN_NAME;
}

// Best-effort split of a stored fullName into first/last. Atlas requires
// both fields; for "Cher" style mononyms we duplicate the value so the
// API call doesn't fail validation. Strips honorifics so a contact like
// "Dr. Jane Smith" becomes firstName=Jane, lastName=Smith.
function splitName(fullName: string | null): { firstName: string; lastName: string } {
  const cleaned = (fullName ?? "")
    .replace(/^\s*(mr|mrs|ms|miss|dr|prof|sir|dame)\.?\s+/i, "")
    .trim();
  if (!cleaned) return { firstName: "Unknown", lastName: "Caller" };
  const parts = cleaned.split(/\s+/);
  if (parts.length === 1) return { firstName: parts[0]!, lastName: parts[0]! };
  return { firstName: parts[0]!, lastName: parts.slice(1).join(" ") };
}

// Atlas only stores E.164. We already store E.164 on the call row (route
// guards it on insert), so usually a passthrough — but the contact row's
// `phone` column is free-form, so we coerce here too.
function toE164(raw: string | null | undefined): string | null {
  if (!raw) return null;
  const s = raw.trim().replace(/[^\d+]/g, "");
  if (!s) return null;
  if (s.startsWith("+") && /^\+[0-9]{8,15}$/.test(s)) return s;
  // Bare digits — assume US if 10 digits, else punt.
  if (/^[0-9]{10}$/.test(s)) return "+1" + s;
  if (/^1[0-9]{10}$/.test(s)) return "+" + s;
  return null;
}

interface AtlasContact {
  firstName: string;
  lastName: string;
  phoneNumber: string;
  [customField: string]: string | number | boolean;
}

/**
 * Resolve the campaign id once per process. Order of preference:
 *   1. ATLAS_CAMPAIGN_ID env var (explicit override).
 *   2. GET /campaign, find one whose `name` matches ATLAS_CAMPAIGN_NAME
 *      (default "Guardian Posse"), case-insensitive.
 *
 * Returns null and logs once if nothing matches — caller should skip the
 * post in that case.
 */
async function resolveCampaignId(apiKey: string): Promise<string | null> {
  const explicit = (process.env[ENV_CAMPAIGN_ID] ?? "").trim();
  if (explicit) return explicit;

  const name = getCampaignName();
  const cacheKey = `${apiKey}\x00${name.toLowerCase()}`;
  const cached = campaignIdCache.get(cacheKey);
  if (cached) return cached;

  try {
    const ac = new AbortController();
    const t = setTimeout(() => ac.abort(), 10_000);
    let resp: Response;
    try {
      resp = await fetch(`${API_BASE}/campaign`, {
        method: "GET",
        headers: { "api-key": apiKey, Accept: "application/json" },
        signal: ac.signal,
        redirect: "error",
      });
    } finally {
      clearTimeout(t);
    }
    if (!resp.ok) {
      console.warn(`[atlas] GET /campaign → HTTP ${resp.status}; cannot resolve "${name}"`);
      return null;
    }
    const data = (await resp.json()) as unknown;
    // Atlas wraps the campaign list in Azure Table Storage's OData shape:
    //   { "odata.metadata": "...", "value": [ { RowKey, name, CompanyName, ... } ] }
    // Older docs hinted at plain arrays / { campaigns } / { data }, so we
    // accept all four. Real data observed: name field is `name` (sometimes
    // with trailing whitespace — trim before compare); id field is RowKey.
    const d = data as any;
    const list: any[] = Array.isArray(d)
      ? d
      : Array.isArray(d?.value) ? d.value
      : Array.isArray(d?.campaigns) ? d.campaigns
      : Array.isArray(d?.data) ? d.data
      : [];
    const wanted = name.trim().toLowerCase();
    const match = list.find((c) => {
      const candidates = [c?.name, c?.Name, c?.CompanyName, c?.BusinessName];
      return candidates.some((v) => typeof v === "string" && v.trim().toLowerCase() === wanted);
    });
    const id = match?.RowKey ?? match?.id ?? match?._id ?? match?.campaignId ?? null;
    if (!id) {
      const sample = list.slice(0, 5).map((c) => c?.name).filter(Boolean).join(", ");
      console.warn(
        `[atlas] No campaign named "${name}" found. Set ${ENV_CAMPAIGN_ID} or ${ENV_CAMPAIGN_NAME}. ` +
          `Available: ${sample || "(none)"}`,
      );
      return null;
    }
    const sid = String(id);
    campaignIdCache.set(cacheKey, sid);
    return sid;
  } catch (err: any) {
    console.error("[atlas] resolveCampaignId failed:", err?.message ?? err);
    return null;
  }
}

/**
 * Post the finalised transcript + caller metadata to YourAtlas as a
 * contact in the configured campaign. Safe to await or fire-and-forget —
 * never throws. Returns true if the contact was actually delivered (2xx),
 * false otherwise (including "not configured", which is the most common
 * false in dev).
 */
export async function fireTranscriptToAtlas(callId: number): Promise<boolean> {
  const apiKey = getApiKey();
  if (!apiKey) return false; // feature disabled

  try {
    const [row] = await db
      .select({
        id: recruiterCallsTable.id,
        twilioCallSid: recruiterCallsTable.twilioCallSid,
        direction: recruiterCallsTable.direction,
        status: recruiterCallsTable.status,
        fromNumber: recruiterCallsTable.fromNumber,
        toNumber: recruiterCallsTable.toNumber,
        durationSec: recruiterCallsTable.durationSec,
        recordingUrl: recruiterCallsTable.recordingUrl,
        startedAt: recruiterCallsTable.startedAt,
        endedAt: recruiterCallsTable.endedAt,
        transcript: recruiterCallsTable.transcript,
        aiSummary: recruiterCallsTable.aiSummary,
        createdAt: recruiterCallsTable.createdAt,
        contactId: recruitingContactsTable.id,
        contactFullName: recruitingContactsTable.fullName,
        contactEmail: recruitingContactsTable.email,
        contactPhone: recruitingContactsTable.phone,
        contactTitle: recruitingContactsTable.title,
        contactCompany: recruitingContactsTable.companyName,
      })
      .from(recruiterCallsTable)
      .leftJoin(
        recruitingContactsTable,
        eq(recruitingContactsTable.id, recruiterCallsTable.contactId),
      )
      .where(eq(recruiterCallsTable.id, callId))
      .limit(1);

    if (!row) {
      console.warn(`[atlas] call id=${callId} not found — skipping`);
      return false;
    }

    const campaignId = await resolveCampaignId(apiKey);
    if (!campaignId) return false;

    const phoneNumber = toE164(row.contactPhone) ?? toE164(row.toNumber);
    if (!phoneNumber) {
      console.warn(`[atlas] call id=${callId} has no E.164 phone — skipping`);
      return false;
    }

    const { firstName, lastName } = splitName(row.contactFullName);

    // AI summary is stored as a JSON string by analyzeCall — flatten the
    // useful top-level fields onto the contact rather than dumping raw
    // JSON, so Atlas's `{{aiSentiment}}` tokens actually work.
    let aiSentiment = "";
    let aiInterest: number | string = "";
    let aiNextAction = "";
    let aiSummaryText = "";
    let aiCompliancePass: boolean | string = "";
    if (row.aiSummary) {
      try {
        const parsed = JSON.parse(row.aiSummary);
        aiSentiment = String(parsed?.sentiment ?? "");
        aiInterest = typeof parsed?.interest_level === "number" ? parsed.interest_level : "";
        aiNextAction = String(parsed?.next_action ?? "");
        aiSummaryText = String(parsed?.summary ?? "");
        aiCompliancePass = parsed?.compliance_fail === true ? false :
          parsed?.compliance_fail === false ? true : "";
      } catch {
        aiSummaryText = String(row.aiSummary).slice(0, 4000);
      }
    }

    const transcriptText = String(row.transcript ?? "").trim();

    // Atlas custom fields end up as {{tokens}} in the agent prompt; keep
    // names camelCase and stable. Don't include nulls — Atlas's UI shows
    // empty strings as "(empty)" which is noisy.
    const customFields: Record<string, string | number | boolean> = {};
    const put = (k: string, v: string | number | boolean | null | undefined) => {
      if (v === null || v === undefined) return;
      if (typeof v === "string" && v.trim() === "") return;
      customFields[k] = typeof v === "string" ? v.slice(0, 8000) : v;
    };
    put("source", "kojie-talent-scout");
    put("callId", row.id);
    put("twilioCallSid", row.twilioCallSid);
    put("callDirection", row.direction);
    put("callStatus", row.status);
    put("callFromNumber", row.fromNumber);
    put("callToNumber", row.toNumber);
    put("callDurationSec", row.durationSec ?? null);
    put("callRecordingUrl", row.recordingUrl);
    put("callStartedAt", row.startedAt ? row.startedAt.toISOString() : null);
    put("callEndedAt", row.endedAt ? row.endedAt.toISOString() : null);
    put("callTranscript", transcriptText);
    put("callTranscriptLength", transcriptText.length);
    put("aiSentiment", aiSentiment);
    put("aiInterestLevel", aiInterest);
    put("aiNextAction", aiNextAction);
    put("aiSummary", aiSummaryText);
    put("compliancePass", aiCompliancePass);
    put("contactEmail", row.contactEmail);
    put("contactTitle", row.contactTitle);
    put("contactCompany", row.contactCompany);

    const contact: AtlasContact = {
      firstName,
      lastName,
      phoneNumber,
      ...customFields,
    };

    // Defensive URL parse so we can't be tricked by a hijacked API_BASE
    // (e.g. someone editing this file to point at evil.example).
    let url: URL;
    try {
      url = new URL(`${API_BASE}/contactlist/contactlists`);
    } catch {
      console.warn("[atlas] API_BASE is not a valid URL — refusing to send");
      return false;
    }
    if (url.protocol !== "https:" || url.hostname.toLowerCase() !== ATLAS_HOSTNAME) {
      console.warn(`[atlas] refusing to POST to non-Atlas host: ${url.hostname}`);
      return false;
    }

    const ac = new AbortController();
    const t = setTimeout(() => ac.abort(), 10_000);
    try {
      const resp = await fetch(url, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "api-key": apiKey,
        },
        body: JSON.stringify({ campaignId, contacts: [contact] }),
        signal: ac.signal,
        redirect: "error",
      });
      if (!resp.ok) {
        const body = await resp.text().catch(() => "");
        console.warn(
          `[atlas] call id=${callId} → HTTP ${resp.status} ${body.slice(0, 200)}`,
        );
        return false;
      }
      return true;
    } finally {
      clearTimeout(t);
    }
  } catch (err: any) {
    console.error(`[atlas] call id=${callId} failed:`, err?.message ?? err);
    return false;
  }
}
